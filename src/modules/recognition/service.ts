import "server-only";
import { writeAudit } from "@/lib/audit";
import { getBooleanSetting } from "@/modules/settings/service";
import { db } from "@/lib/db";
import { slugify } from "@/lib/slug";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";
import { scheduleRecognitionFeed } from "@/modules/pulse/recognition-feed";
import type { CategoryInput, RecognitionInput } from "./schemas";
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

  if (input.categoryId) {
    const category = await db.recognitionCategory.findFirst({
      where: { id: input.categoryId, isActive: true },
      select: { id: true },
    });
    if (!category) throw new ForbiddenError("recognition:create");
  }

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
    scheduleRecognitionFeed(post.id);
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

  if (decision === "APPROVED") scheduleRecognitionFeed(postId);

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

/** HR highlights a published recognition on the wall (or removes the highlight). */
export async function setRecognitionHighlight(
  principal: Principal,
  postId: string,
  highlighted: boolean,
): Promise<void> {
  if (!can(principal, "recognition:moderate"))
    throw new ForbiddenError("recognition:moderate");
  const result = await db.recognitionPost.updateMany({
    where: { id: postId, moderation: "APPROVED", deletedAt: null },
    data: { isHighlighted: highlighted, highlightedAt: highlighted ? new Date() : null },
  });
  if (result.count === 0) throw new Error("Recognition not found");
  await writeAudit({
    actorId: principal.userId,
    action: highlighted ? "recognition.highlight" : "recognition.unhighlight",
    entityType: "RecognitionPost",
    entityId: postId,
  });
}

function categorySlug(name: string): string {
  return `${slugify(name).slice(0, 50) || "categoria"}-${Date.now().toString(36)}`;
}

/** Creates or updates a recognition category (HR). Categories are never deleted. */
export async function saveRecognitionCategory(
  principal: Principal,
  input: CategoryInput,
): Promise<void> {
  if (!can(principal, "recognition:moderate"))
    throw new ForbiddenError("recognition:moderate");
  const data = { name: input.name, sortOrder: input.sortOrder, isActive: input.isActive };
  const category = input.categoryId
    ? await db.recognitionCategory.update({
        where: { id: input.categoryId },
        data,
        select: { id: true },
      })
    : await db.recognitionCategory.create({
        data: { ...data, slug: categorySlug(input.name) },
        select: { id: true },
      });
  await writeAudit({
    actorId: principal.userId,
    action: input.categoryId
      ? "recognition.category.update"
      : "recognition.category.create",
    entityType: "RecognitionCategory",
    entityId: category.id,
    metadata: { name: input.name, isActive: input.isActive },
  });
  translateAfterSave("recognitionCategory", category.id);
}
