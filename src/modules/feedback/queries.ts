import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { FeedbackStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { localize, localizeRelation } from "@/modules/translations/service";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";

const listSelect = {
  id: true,
  reference: true,
  subject: true,
  status: true,
  priority: true,
  isAnonymous: true,
  createdAt: true,
  updatedAt: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.FeedbackSelect;

export type FeedbackListRow = Prisma.FeedbackGetPayload<{ select: typeof listSelect }>;

/** The submitter's own feedback (anonymous items are never linked to a user). */
export async function listOwnFeedback(
  userId: string,
  page: PageRequest,
): Promise<Paginated<FeedbackListRow>> {
  const where = { authorId: userId };
  const [items, total] = await Promise.all([
    db.feedback.findMany({
      where,
      select: listSelect,
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.feedback.count({ where }),
  ]);
  return {
    items: await localizeRelation("feedbackCategory", items, "category"),
    meta: buildPageMeta(page, total),
  };
}

export function getOwnFeedback(id: string, userId: string) {
  return db.feedback.findFirst({
    where: { id, authorId: userId },
    select: {
      ...listSelect,
      body: true,
      resolvedAt: true,
      comments: {
        where: { isInternal: false },
        select: {
          id: true,
          body: true,
          createdAt: true,
          author: { select: { profile: { select: { displayName: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

// ───────────────────────────── Review ─────────────────────────────

export interface ReviewFilters {
  status?: FeedbackStatus;
  categoryId?: string;
}

/**
 * Reviewer list. The author is only returned for non-anonymous submissions;
 * for anonymous ones the column is never read, so it cannot leak by accident.
 */
export async function listFeedbackForReview(filters: ReviewFilters, page: PageRequest) {
  const where: Prisma.FeedbackWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
  };
  const [rows, total] = await Promise.all([
    db.feedback.findMany({
      where,
      select: {
        ...listSelect,
        author: { select: { profile: { select: { displayName: true } } } },
        assigneeId: true,
        _count: { select: { comments: true } },
      },
      orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "asc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.feedback.count({ where }),
  ]);
  const items = rows.map(({ author, ...row }) => ({
    ...row,
    authorName: row.isAnonymous ? null : (author?.profile?.displayName ?? null),
  }));
  return {
    items: await localizeRelation("feedbackCategory", items, "category"),
    meta: buildPageMeta(page, total),
  };
}

export async function getFeedbackForReview(id: string) {
  const row = await db.feedback.findUnique({
    where: { id },
    select: {
      ...listSelect,
      body: true,
      categoryId: true,
      assigneeId: true,
      resolvedAt: true,
      author: { select: { id: true, profile: { select: { displayName: true } } } },
      comments: {
        select: {
          id: true,
          body: true,
          isInternal: true,
          createdAt: true,
          author: { select: { profile: { select: { displayName: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!row) return null;
  const { author, ...rest } = row;
  return {
    ...rest,
    author: row.isAnonymous ? null : author,
  };
}

export type FeedbackForReview = NonNullable<
  Awaited<ReturnType<typeof getFeedbackForReview>>
>;

export async function listFeedbackCategories() {
  const rows = await db.feedbackCategory.findMany({
    select: { id: true, name: true },
    orderBy: { sortOrder: "asc" },
  });
  return localize("feedbackCategory", rows);
}

export function listReviewers() {
  return db.user.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      roles: {
        some: {
          role: { permissions: { some: { permission: { key: "feedback:review" } } } },
        },
      },
    },
    select: { id: true, profile: { select: { displayName: true } } },
    orderBy: { profile: { displayName: "asc" } },
  });
}
