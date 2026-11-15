import "server-only";
import { writeAudit } from "@/lib/audit";
import { getBooleanSetting } from "@/modules/settings/service";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";
import type { RecognitionInput } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

/**
 * Posts from moderators are published immediately; everyone else's go to the
 * moderation queue so the module stays appropriate for a corporate setting.
 */
export async function createRecognition(
  principal: Principal,
  input: RecognitionInput,
): Promise<{ id: string; approved: boolean }> {
  if (!can(principal, "recognition:create"))
    throw new ForbiddenError("recognition:create");
  if (input.recipientId === principal.userId)
    throw new ForbiddenError("recognition:create");

  const approved =
    can(principal, "recognition:moderate") ||
    !(await getBooleanSetting("recognition.requireModeration"));
  const now = new Date();
  const post = await db.recognitionPost.create({
    data: {
      ...input,
      authorId: principal.userId,
      moderation: approved ? "APPROVED" : "PENDING",
      moderatedById: approved ? principal.userId : null,
      moderatedAt: approved ? now : null,
      publishedAt: approved ? now : null,
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "recognition.create",
    entityType: "RecognitionPost",
    entityId: post.id,
    metadata: { approved },
  });
  translateAfterSave("recognition", post.id);

  if (approved) {
    if (input.recipientId) {
      await notifyUsers([input.recipientId], {
        type: "RECOGNITION",
        title: input.title,
        href: "/recognition",
      });
    }
  } else {
    const moderators = await userIdsWithPermission("recognition:moderate");
    await notifyUsers(
      moderators,
      { type: "RECOGNITION", title: input.title, href: "/recognition/moderate" },
      principal.userId,
    );
  }
  return { id: post.id, approved };
}

export async function moderateRecognition(
  principal: Principal,
  postId: string,
  decision: "APPROVED" | "REJECTED",
): Promise<void> {
  if (!can(principal, "recognition:moderate"))
    throw new ForbiddenError("recognition:moderate");
  const post = await db.recognitionPost.findFirst({
    where: { id: postId, moderation: "PENDING", deletedAt: null },
    select: { authorId: true, recipientId: true, title: true },
  });
  if (!post) throw new Error("Post not found or already moderated");

  const now = new Date();
  await db.recognitionPost.update({
    where: { id: postId },
    data: {
      moderation: decision,
      moderatedById: principal.userId,
      moderatedAt: now,
      publishedAt: decision === "APPROVED" ? now : null,
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: `recognition.${decision.toLowerCase()}`,
    entityType: "RecognitionPost",
    entityId: postId,
  });

  const recipients =
    decision === "APPROVED"
      ? [post.authorId, ...(post.recipientId ? [post.recipientId] : [])]
      : [post.authorId];
  await notifyUsers(
    recipients,
    { type: "RECOGNITION", title: post.title, body: decision, href: "/recognition" },
    principal.userId,
  );
}
