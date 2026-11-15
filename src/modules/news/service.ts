import "server-only";
import type { ContentStatus } from "@/generated/prisma/enums";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import { ForbiddenError, type Principal } from "@/modules/authorization/policy";
import { canEditArticle, canPublishArticle, manageableDepartmentIds } from "./access";
import { notifyAudience } from "@/modules/notifications/service";
import { audienceRows, audienceSelectionFromRows } from "./audience";
import type { ArticleInput } from "./schemas";
import { canTransition, transitionData } from "./workflow";
import { translateAfterSave } from "@/modules/translations/service";

async function resolveSlug(title: string, currentId?: string): Promise<string> {
  const base = slugify(title);
  const conflicts = await db.article.findMany({
    where: {
      slug: { startsWith: base },
      ...(currentId ? { id: { not: currentId } } : {}),
    },
    select: { slug: true },
  });
  return uniqueSlug(base, new Set(conflicts.map((row) => row.slug)));
}

async function resolveTagIds(names: string[]): Promise<string[]> {
  const tags = await Promise.all(
    names.map((name) =>
      db.tag.upsert({
        where: { slug: slugify(name) },
        update: {},
        create: { slug: slugify(name), name },
        select: { id: true },
      }),
    ),
  );
  return tags.map((tag) => tag.id);
}

function assertDepartmentAllowed(
  principal: Principal,
  departmentId: string | null,
): void {
  const allowed = manageableDepartmentIds(principal);
  if (allowed === null) return;
  if (!departmentId || !allowed.includes(departmentId)) {
    throw new ForbiddenError("news:manage_department");
  }
}

function articleData(input: ArticleInput) {
  return {
    title: input.title,
    summary: input.summary,
    body: input.body,
    categoryId: input.categoryId,
    departmentId: input.departmentId,
    featuredImageId: input.featuredImageId,
    urgency: input.urgency,
    isFeatured: input.isFeatured,
    isPinned: input.isPinned,
    requiresReadConfirm: input.requiresReadConfirm,
    allowComments: input.allowComments,
    allowReactions: input.allowReactions,
  };
}

function audienceData(input: ArticleInput) {
  return audienceRows({
    mode: input.audienceMode,
    departmentIds: input.audienceDepartmentIds,
    locationIds: input.audienceLocationIds,
    roleKeys: input.audienceRoleKeys,
  });
}

export async function createArticle(
  principal: Principal,
  input: ArticleInput,
): Promise<string> {
  // Department-scoped managers may only create within their departments.
  if (
    manageableDepartmentIds(principal) !== null &&
    !principal.permissions.has("news:create")
  ) {
    throw new ForbiddenError("news:create");
  }
  if (manageableDepartmentIds(principal) !== null && input.departmentId) {
    assertDepartmentAllowed(principal, input.departmentId);
  }

  const [slug, tagIds] = await Promise.all([
    resolveSlug(input.title),
    resolveTagIds(input.tags),
  ]);
  const article = await db.article.create({
    data: {
      ...articleData(input),
      slug,
      authorId: principal.userId,
      status: "DRAFT",
      tags: { create: tagIds.map((tagId) => ({ tagId })) },
      audiences: { create: audienceData(input) },
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "news.create",
    entityType: "Article",
    entityId: article.id,
  });
  translateAfterSave("article", article.id);
  return article.id;
}

export async function updateArticle(
  principal: Principal,
  articleId: string,
  input: ArticleInput,
): Promise<void> {
  const existing = await db.article.findFirst({
    where: { id: articleId, deletedAt: null },
    select: { authorId: true, departmentId: true, title: true, slug: true, status: true },
  });
  if (!existing) throw new Error("Article not found");
  if (!canEditArticle(principal, existing)) throw new ForbiddenError("news:create");
  if (manageableDepartmentIds(principal) !== null) {
    assertDepartmentAllowed(principal, input.departmentId);
  }

  // Keep published slugs stable so links don't break.
  const slug =
    existing.status === "PUBLISHED" || existing.title === input.title
      ? existing.slug
      : await resolveSlug(input.title, articleId);
  const tagIds = await resolveTagIds(input.tags);

  await db.$transaction([
    db.articleTag.deleteMany({ where: { articleId } }),
    db.articleAudience.deleteMany({ where: { articleId } }),
    db.article.update({
      where: { id: articleId },
      data: {
        ...articleData(input),
        slug,
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
        audiences: { create: audienceData(input) },
      },
    }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "news.update",
    entityType: "Article",
    entityId: articleId,
  });
  translateAfterSave("article", articleId);
}

export async function changeArticleStatus(
  principal: Principal,
  articleId: string,
  next: ContentStatus,
  scheduledFor: Date | null,
): Promise<void> {
  const existing = await db.article.findFirst({
    where: { id: articleId, deletedAt: null },
    select: { authorId: true, departmentId: true, status: true, scheduledFor: true },
  });
  if (!existing) throw new Error("Article not found");
  if (!canEditArticle(principal, existing)) throw new ForbiddenError("news:create");

  const publisher = canPublishArticle(principal, existing);
  if (!canTransition(existing.status, next, publisher)) {
    throw new ForbiddenError("news:publish");
  }
  if (next === "SCHEDULED" && (!scheduledFor || scheduledFor <= new Date())) {
    throw new Error("Scheduled date must be in the future");
  }

  await db.article.update({
    where: { id: articleId },
    data: transitionData(next, new Date(), scheduledFor ?? existing.scheduledFor),
  });
  await writeAudit({
    actorId: principal.userId,
    action: `news.status.${next.toLowerCase()}`,
    entityType: "Article",
    entityId: articleId,
    metadata: { from: existing.status, to: next, scheduledFor },
  });

  if (next === "PUBLISHED" && existing.status !== "PUBLISHED") {
    await notifyOnPublish(articleId, principal.userId);
  }
}

/**
 * In-app announcement for articles that need attention: urgent/important
 * news and mandatory reads. Routine news is not pushed, to avoid noise.
 */
async function notifyOnPublish(articleId: string, actorId: string): Promise<void> {
  const article = await db.article.findUnique({
    where: { id: articleId },
    select: {
      slug: true,
      title: true,
      summary: true,
      urgency: true,
      requiresReadConfirm: true,
      audiences: {
        select: { type: true, departmentId: true, locationId: true, roleKey: true },
      },
    },
  });
  if (!article) return;
  if (article.urgency === "NORMAL" && !article.requiresReadConfirm) return;
  await notifyAudience(
    audienceSelectionFromRows(article.audiences),
    {
      type: "ANNOUNCEMENT",
      title: article.title,
      body: article.summary,
      href: `/news/${article.slug}`,
    },
    actorId,
  );
}

export async function confirmArticleRead(
  principal: Principal,
  articleId: string,
): Promise<void> {
  await db.articleRead.upsert({
    where: { articleId_userId: { articleId, userId: principal.userId } },
    update: { confirmedAt: new Date() },
    create: { articleId, userId: principal.userId, confirmedAt: new Date() },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "news.read_confirmed",
    entityType: "Article",
    entityId: articleId,
  });
}

export async function softDeleteArticle(
  principal: Principal,
  articleId: string,
): Promise<void> {
  const existing = await db.article.findFirst({
    where: { id: articleId, deletedAt: null },
    select: { authorId: true, departmentId: true },
  });
  if (!existing) throw new Error("Article not found");
  if (!canPublishArticle(principal, existing)) throw new ForbiddenError("news:publish");
  await db.article.update({ where: { id: articleId }, data: { deletedAt: new Date() } });
  await writeAudit({
    actorId: principal.userId,
    action: "news.delete",
    entityType: "Article",
    entityId: articleId,
  });
}
