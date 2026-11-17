import "server-only";
import { after } from "next/server";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { type Principal, can } from "@/modules/authorization/policy";
import { reverseActivityXp, tryAwardActivityXp } from "@/modules/play/activity";
import { MAX_POST_VIDEOS, PulseError, isRewardablePost } from "./constants";
import {
  assertCanPostInGroup,
  assertWithinRateLimit,
  canModeratePost,
  filterMentionTargets,
  findVisiblePost,
  requirePulsePermission,
} from "./guards";
import { extractMentionIds } from "./mentions";
import { notifyAnnouncement, notifyMentions } from "./notify";
import type { EditPostInput, PostInput } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

/** Media must be the author's own fresh uploads: images or (one) video. */
async function verifyMedia(userId: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const assets = await db.mediaAsset.findMany({
    where: {
      id: { in: [...ids] },
      uploadedById: userId,
      kind: { in: ["image", "video"] },
      pulsePostMedia: { none: {} },
    },
    select: { kind: true },
  });
  const videos = assets.filter((asset) => asset.kind === "video").length;
  if (assets.length !== ids.length || videos > MAX_POST_VIDEOS) {
    throw new PulseError("invalid_media");
  }
}

async function mentionTargets(
  body: string,
  groupId: string | null,
  authorId: string,
): Promise<string[]> {
  const ids = extractMentionIds(body).filter((id) => id !== authorId);
  return filterMentionTargets(ids, groupId);
}

export async function createPost(
  principal: Principal,
  input: PostInput,
): Promise<{ id: string }> {
  requirePulsePermission(principal, "pulse:post");
  const groupRole = input.groupId
    ? await assertCanPostInGroup(principal, input.groupId)
    : null;
  if (input.kind === "ANNOUNCEMENT" && groupRole !== "ADMIN") {
    requirePulsePermission(principal, "pulse:announce");
  }
  await assertWithinRateLimit("posts", principal.userId);
  await verifyMedia(principal.userId, input.mediaIds);
  const mentioned = await mentionTargets(input.body, input.groupId, principal.userId);

  const post = await db.pulsePost.create({
    data: {
      authorId: principal.userId,
      groupId: input.groupId,
      kind: input.kind,
      body: input.body,
      media: {
        create: input.mediaIds.map((assetId, sortOrder) => ({ assetId, sortOrder })),
      },
      mentions: { create: mentioned.map((userId) => ({ userId })) },
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.post.create",
    entityType: "PulsePost",
    entityId: post.id,
    metadata: { kind: input.kind, groupId: input.groupId, media: input.mediaIds.length },
  });
  translateAfterSave("pulsePost", post.id);

  // Notifications and points are side effects: they run after the response,
  // so publishing does not wait for them (an announcement notifies everyone).
  after(async () => {
    try {
      await notifyMentions(
        mentioned,
        { postId: post.id, body: input.body, inComment: false },
        principal.userId,
      );
      if (input.kind === "ANNOUNCEMENT") {
        await notifyAnnouncement(
          { id: post.id, body: input.body, groupId: input.groupId },
          principal.userId,
        );
      }
      if (isRewardablePost(input.body, input.mediaIds.length)) {
        await tryAwardActivityXp({
          userId: principal.userId,
          rule: "pulse.post",
          subjectId: post.id,
          description: "Publicação no CdM Pulse",
        });
      }
    } catch (error: unknown) {
      logger.error("pulse.post.after_create_failed", error, { postId: post.id });
    }
  });
  return post;
}

/** Authors edit their own text; new mentions are notified, removed ones dropped. */
export async function editPost(
  principal: Principal,
  input: EditPostInput,
): Promise<void> {
  const post = await findVisiblePost(principal, input.postId);
  if (post.authorId !== principal.userId || post.kind === "RECOGNITION") {
    throw new PulseError("forbidden");
  }
  const mentioned = await mentionTargets(input.body, post.groupId, principal.userId);
  const before = await db.pulseMention.findMany({
    where: { postId: post.id },
    select: { userId: true },
  });
  const previous = new Set(before.map((row) => row.userId));

  await db.$transaction([
    db.pulsePost.update({
      where: { id: post.id },
      data: { body: input.body, editedAt: new Date() },
    }),
    db.pulseMention.deleteMany({
      where: { postId: post.id, userId: { notIn: mentioned } },
    }),
    db.pulseMention.createMany({
      data: mentioned.map((userId) => ({ postId: post.id, userId })),
      skipDuplicates: true,
    }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.post.edit",
    entityType: "PulsePost",
    entityId: post.id,
  });
  translateAfterSave("pulsePost", post.id);
  await notifyMentions(
    mentioned.filter((id) => !previous.has(id)),
    { postId: post.id, body: input.body, inComment: false },
    principal.userId,
  );
}

/**
 * Soft delete (kept for the audit trail and retention policy). Authors delete
 * their own posts; moderators and group administrators any post they manage.
 * Participation points for the post are taken back.
 */
export async function deletePost(principal: Principal, postId: string): Promise<void> {
  const post = await findVisiblePost(principal, postId);
  const isAuthor = post.authorId === principal.userId;
  if (!isAuthor && !(await canModeratePost(principal, post))) {
    throw new PulseError("forbidden");
  }
  await db.pulsePost.update({
    where: { id: post.id },
    data: { deletedAt: new Date(), isPinned: false },
  });
  await writeAudit({
    actorId: principal.userId,
    action: isAuthor ? "pulse.post.delete" : "pulse.post.remove",
    entityType: "PulsePost",
    entityId: post.id,
    metadata: { authorId: post.authorId },
  });
  await reverseActivityXp("pulse.post", post.id, "Publicação removida do CdM Pulse");
}

/** Company feed: announcers; community feed: its administrators too. */
export async function setPostPinned(
  principal: Principal,
  postId: string,
  pinned: boolean,
): Promise<void> {
  const post = await findVisiblePost(principal, postId);
  const allowed =
    can(principal, "pulse:announce") ||
    (post.groupId !== null && (await canModeratePost(principal, post)));
  if (!allowed) throw new PulseError("forbidden");
  await db.pulsePost.update({
    where: { id: post.id },
    data: { isPinned: pinned, pinnedAt: pinned ? new Date() : null },
  });
  await writeAudit({
    actorId: principal.userId,
    action: pinned ? "pulse.post.pin" : "pulse.post.unpin",
    entityType: "PulsePost",
    entityId: post.id,
  });
}
