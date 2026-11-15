import { localize, nestedRelation } from "@/modules/translations/service";
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { ContentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import type { Principal } from "@/modules/authorization/policy";
import { manageableDepartmentIds } from "./access";
import { audienceWhere } from "./audience";

export interface NewsFilters {
  q?: string;
  categorySlug?: string;
  tagSlug?: string;
}

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  urgency: true,
  isFeatured: true,
  isPinned: true,
  requiresReadConfirm: true,
  publishedAt: true,
  category: { select: { id: true, slug: true, name: true, colour: true } },
  department: { select: { slug: true, name: true } },
  author: { select: { profile: { select: { displayName: true } } } },
  featuredImage: { select: { id: true, kind: true } },
} satisfies Prisma.ArticleSelect;

export type ArticleCard = Prisma.ArticleGetPayload<{ select: typeof cardSelect }>;

/** Article text and category name in the reader's language. */
function localizeArticles<T extends { id: string; category: { id: string } | null }>(
  rows: readonly T[],
): Promise<T[]> {
  return localize("article", rows, [
    nestedRelation<T, "category">("newsCategory", "category"),
  ]);
}

/**
 * Promotes due scheduled articles. Called lazily from reads so no scheduler
 * is needed in Phase 2; Phase 4 may move this to a cron.
 */
export async function publishDueArticles(now = new Date()): Promise<void> {
  await db.article.updateMany({
    where: { status: "SCHEDULED", scheduledFor: { lte: now }, deletedAt: null },
    data: { status: "PUBLISHED", publishedAt: now, scheduledFor: null },
  });
}

function publishedWhere(principal: Principal, now: Date): Prisma.ArticleWhereInput {
  return {
    status: "PUBLISHED",
    deletedAt: null,
    publishedAt: { lte: now },
    ...audienceWhere(principal),
  };
}

export async function listPublishedArticles(
  principal: Principal,
  filters: NewsFilters,
  page: PageRequest,
): Promise<Paginated<ArticleCard>> {
  const now = new Date();
  await publishDueArticles(now);
  const q = filters.q?.trim();
  const where: Prisma.ArticleWhereInput = {
    AND: [
      publishedWhere(principal, now),
      filters.categorySlug ? { category: { slug: filters.categorySlug } } : {},
      filters.tagSlug ? { tags: { some: { tag: { slug: filters.tagSlug } } } } : {},
      q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { summary: { contains: q, mode: "insensitive" } },
              { body: { contains: q, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };
  const [items, total] = await Promise.all([
    db.article.findMany({
      where,
      select: cardSelect,
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.article.count({ where }),
  ]);
  return { items: await localizeArticles(items), meta: buildPageMeta(page, total) };
}

export async function listFeaturedArticles(
  principal: Principal,
  take = 4,
): Promise<ArticleCard[]> {
  const now = new Date();
  await publishDueArticles(now);
  const rows = await db.article.findMany({
    where: {
      ...publishedWhere(principal, now),
      OR: [{ isFeatured: true }, { isPinned: true }],
    },
    select: cardSelect,
    orderBy: [{ isPinned: "desc" }, { urgency: "desc" }, { publishedAt: "desc" }],
    take,
  });
  return localizeArticles(rows);
}

export async function listDepartmentArticles(
  principal: Principal,
  departmentId: string,
  take = 4,
): Promise<ArticleCard[]> {
  const rows = await db.article.findMany({
    where: { ...publishedWhere(principal, new Date()), departmentId },
    select: cardSelect,
    orderBy: { publishedAt: "desc" },
    take,
  });
  return localizeArticles(rows);
}

export async function getPublishedArticle(slug: string, principal: Principal) {
  const article = await db.article.findFirst({
    where: { slug, ...publishedWhere(principal, new Date()) },
    select: {
      ...cardSelect,
      authorId: true,
      departmentId: true,
      body: true,
      allowComments: true,
      allowReactions: true,
      updatedAt: true,
      tags: { select: { tag: { select: { slug: true, name: true } } } },
      reads: { where: { userId: principal.userId }, select: { confirmedAt: true } },
    },
  });
  if (!article) return null;
  const [localized] = await localizeArticles([article]);
  return localized ?? article;
}

export async function recordArticleRead(
  articleId: string,
  userId: string,
): Promise<void> {
  await db.articleRead.upsert({
    where: { articleId_userId: { articleId, userId } },
    update: {},
    create: { articleId, userId },
  });
}

/** Articles that still need the user's read confirmation. */
export async function listPendingConfirmations(principal: Principal, take = 5) {
  return db.article.findMany({
    where: {
      ...publishedWhere(principal, new Date()),
      requiresReadConfirm: true,
      reads: { none: { userId: principal.userId, confirmedAt: { not: null } } },
    },
    select: { id: true, slug: true, title: true, urgency: true, publishedAt: true },
    orderBy: { publishedAt: "desc" },
    take,
  });
}

// ───────────────────────────── Editorial ─────────────────────────────

export interface EditorialFilters {
  status?: ContentStatus;
  q?: string;
}

const editorialSelect = {
  id: true,
  slug: true,
  title: true,
  status: true,
  urgency: true,
  isPinned: true,
  scheduledFor: true,
  publishedAt: true,
  updatedAt: true,
  authorId: true,
  departmentId: true,
  category: { select: { name: true } },
  department: { select: { name: true } },
  author: { select: { profile: { select: { displayName: true } } } },
} satisfies Prisma.ArticleSelect;

export type EditorialRow = Prisma.ArticleGetPayload<{ select: typeof editorialSelect }>;

/** Editorial scope: publishers see everything; others their departments + own drafts. */
function editorialScope(principal: Principal): Prisma.ArticleWhereInput {
  const departmentIds = manageableDepartmentIds(principal);
  if (departmentIds === null) return {};
  return {
    OR: [
      { authorId: principal.userId },
      ...(departmentIds.length > 0 ? [{ departmentId: { in: departmentIds } }] : []),
    ],
  };
}

export async function listEditorialArticles(
  principal: Principal,
  filters: EditorialFilters,
  page: PageRequest,
): Promise<Paginated<EditorialRow>> {
  const q = filters.q?.trim();
  const where: Prisma.ArticleWhereInput = {
    AND: [
      { deletedAt: null },
      editorialScope(principal),
      filters.status ? { status: filters.status } : {},
      q ? { title: { contains: q, mode: "insensitive" } } : {},
    ],
  };
  const [items, total] = await Promise.all([
    db.article.findMany({
      where,
      select: editorialSelect,
      orderBy: { updatedAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.article.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}

export async function getArticleForEdit(id: string) {
  return db.article.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      body: true,
      status: true,
      urgency: true,
      isFeatured: true,
      isPinned: true,
      requiresReadConfirm: true,
      allowComments: true,
      allowReactions: true,
      categoryId: true,
      departmentId: true,
      featuredImage: { select: { id: true, kind: true } },
      authorId: true,
      scheduledFor: true,
      publishedAt: true,
      tags: { select: { tag: { select: { name: true } } } },
      audiences: {
        select: { type: true, departmentId: true, locationId: true, roleKey: true },
      },
      _count: { select: { reads: { where: { confirmedAt: { not: null } } } } },
    },
  });
}

export type ArticleForEdit = NonNullable<Awaited<ReturnType<typeof getArticleForEdit>>>;

export async function listCategories() {
  const rows = await db.category.findMany({
    select: { id: true, slug: true, name: true, colour: true },
    orderBy: { sortOrder: "asc" },
  });
  return localize("newsCategory", rows);
}
