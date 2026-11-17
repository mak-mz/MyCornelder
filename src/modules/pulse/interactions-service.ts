import "server-only";
import { getTranslations } from "next-intl/server";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { createRateLimiter } from "@/lib/rate-limit";
import type { Principal } from "@/modules/authorization/policy";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";
import { PulseError } from "./constants";
import {
  assertWithinRateLimit,
  canModeratePost,
  filterMentionTargets,
  findVisiblePost,
  requirePulsePermission,
} from "./guards";
import { extractMentionIds } from "./mentions";
import { notifyComment, notifyMentions, notifyReaction } from "./notify";
import type { CommentInput, ReactionInput, ReportInput } from "./schemas";
import { isUniqueViolation } from "@/lib/db-errors";
import { translateAfterSave } from "@/modules/translations/service";

/**
 * Comments, reactions and reports. Likes and comments never earn points
 * (spec §5: no incentive for meaningless engagement).
 */

const REACTIONS_PER_MINUTE = 60;
const reactionLimiter = createRateLimiter({
  limit: REACTIONS_PER_MINUTE,
  windowMs: 60_000,
});

/** A visible, live comment together with its (visible) post. */
async function findVisibleComment(principal: Principal, commentId: string) {
  const comment = await db.pulseComment.findFirst({
    where: { id: commentId, deletedAt: null, hiddenAt: null },
    select: { id: true, postId: true, authorId: true, parentId: true },
  });
  if (!comment) throw new PulseError("not_found");
  const post = await findVisiblePost(principal, comment.postId);
  return { comment, post };
}

export async function addComment(
  principal: Principal,
  input: CommentInput,
): Promise<{ id: string }> {
  requirePulsePermission(principal, "pulse:post");
  const post = await findVisiblePost(principal, input.postId);
  await assertWithinRateLimit("comments", principal.userId);

  // One level of replies: answering a reply attaches to its top-level comment.
  let parentId: string | null = null;
  let parentAuthorId: string | null = null;
  if (input.parentId) {
    const parent = await db.pulseComment.findFirst({
      where: { id: input.parentId, postId: post.id, deletedAt: null, hiddenAt: null },
      select: { id: true, parentId: true, authorId: true },
    });
    if (!parent) throw new PulseError("not_found");
    parentId = parent.parentId ?? parent.id;
    parentAuthorId = parent.authorId;
  }

  const mentioned = await filterMentionTargets(
    extractMentionIds(input.body).filter((id) => id !== principal.userId),
    post.groupId,
  );
  const comment = await db.pulseComment.create({
    data: {
      postId: post.id,
      authorId: principal.userId,
      parentId,
      body: input.body,
      mentions: { create: mentioned.map((userId) => ({ userId })) },
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.comment.create",
    entityType: "PulseComment",
    entityId: comment.id,
    metadata: { postId: post.id, reply: Boolean(parentId) },
  });
  translateAfterSave("pulseComment", comment.id);

  await notifyMentions(
    mentioned,
    { postId: post.id, body: input.body, inComment: true },
    principal.userId,
  );
  await notifyComment(
    post,
    { body: input.body, parentAuthorId },
    principal.userId,
    mentioned,
  );
  return comment;
}

export async function editComment(
  principal: Principal,
  commentId: string,
  body: string,
): Promise<void> {
  const { comment, post } = await findVisibleComment(principal, commentId);
  if (comment.authorId !== principal.userId) throw new PulseError("forbidden");
  const mentioned = await filterMentionTargets(
    extractMentionIds(body).filter((id) => id !== principal.userId),
    post.groupId,
  );
  const before = await db.pulseMention.findMany({
    where: { commentId },
    select: { userId: true },
  });
  const previous = new Set(before.map((row) => row.userId));
  await db.$transaction([
    db.pulseComment.update({
      where: { id: commentId },
      data: { body, editedAt: new Date() },
    }),
    db.pulseMention.deleteMany({ where: { commentId, userId: { notIn: mentioned } } }),
    db.pulseMention.createMany({
      data: mentioned.map((userId) => ({ commentId, userId })),
      skipDuplicates: true,
    }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.comment.edit",
    entityType: "PulseComment",
    entityId: commentId,
  });
  translateAfterSave("pulseComment", commentId);
  await notifyMentions(
    mentioned.filter((id) => !previous.has(id)),
    { postId: post.id, body, inComment: true },
    principal.userId,
  );
}

export async function deleteComment(
  principal: Principal,
  commentId: string,
): Promise<void> {
  const { comment, post } = await findVisibleComment(principal, commentId);
  const isAuthor = comment.authorId === principal.userId;
  if (!isAuthor && !(await canModeratePost(principal, post))) {
    throw new PulseError("forbidden");
  }
  await db.pulseComment.update({
    where: { id: commentId },
    data: { deletedAt: new Date() },
  });
  await writeAudit({
    actorId: principal.userId,
    action: isAuthor ? "pulse.comment.delete" : "pulse.comment.remove",
    entityType: "PulseComment",
    entityId: commentId,
    metadata: { postId: post.id, authorId: comment.authorId },
  });
}

/** Sets, changes or (kind "none") removes the viewer's reaction. */
export async function setReaction(
  principal: Principal,
  input: ReactionInput,
): Promise<void> {
  requirePulsePermission(principal, "pulse:post");
  if (!reactionLimiter.check(principal.userId).allowed) {
    throw new PulseError("rate_limited");
  }
  const post = await findVisiblePost(principal, input.postId);
  const key = { postId_userId: { postId: post.id, userId: principal.userId } };
  if (input.kind === "none") {
    await db.pulseReaction.deleteMany({
      where: { postId: post.id, userId: principal.userId },
    });
    return;
  }
  const existing = await db.pulseReaction.findUnique({
    where: key,
    select: { kind: true },
  });
  await db.pulseReaction.upsert({
    where: key,
    update: { kind: input.kind },
    create: { postId: post.id, userId: principal.userId, kind: input.kind },
  });
  // Notify on the first reaction only, never on changes (no notification spam).
  if (!existing) await notifyReaction(post, principal.userId);
}

/** Reports go to moderators; one report per person per item. */
export async function reportContent(
  principal: Principal,
  input: ReportInput,
): Promise<void> {
  requirePulsePermission(principal, "pulse:view");
  let authorId: string;
  if (input.postId) {
    authorId = (await findVisiblePost(principal, input.postId)).authorId;
  } else if (input.commentId) {
    authorId = (await findVisibleComment(principal, input.commentId)).comment.authorId;
  } else {
    throw new PulseError("not_found");
  }
  if (authorId === principal.userId) throw new PulseError("own_content");
  await assertWithinRateLimit("reports", principal.userId);
  try {
    const report = await db.pulseReport.create({
      data: {
        reporterId: principal.userId,
        postId: input.postId,
        commentId: input.commentId,
        reason: input.reason,
        details: input.details,
      },
      select: { id: true },
    });
    await writeAudit({
      actorId: principal.userId,
      action: "pulse.report.create",
      entityType: "PulseReport",
      entityId: report.id,
      metadata: {
        postId: input.postId,
        commentId: input.commentId,
        reason: input.reason,
      },
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) throw new PulseError("already_reported");
    throw error;
  }
  await notifyModeratorsOfFirstReport(input);
}

/** One notification per reported item (its first open report), not per report. */
async function notifyModeratorsOfFirstReport(input: ReportInput): Promise<void> {
  const open = await db.pulseReport.count({
    where: {
      status: "OPEN",
      ...(input.postId ? { postId: input.postId } : { commentId: input.commentId }),
    },
  });
  if (open !== 1) return;
  const t = await getTranslations({ locale: "pt", namespace: "pulse.notify" });
  const moderators = await userIdsWithPermission("pulse:moderate");
  await notifyUsers(moderators, {
    type: "SYSTEM",
    title: t(input.postId ? "reportedPost" : "reportedComment"),
    href: "/admin/pulse",
  });
}
