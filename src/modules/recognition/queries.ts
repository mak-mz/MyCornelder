import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { localize, nestedRelation } from "@/modules/translations/service";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";

const postSelect = {
  id: true,
  kind: true,
  title: true,
  body: true,
  moderation: true,
  isHighlighted: true,
  publishedAt: true,
  category: { select: { id: true, name: true } },
  createdAt: true,
  image: { select: { id: true, kind: true } },
  author: { select: { profile: { select: { userId: true, displayName: true } } } },
  recipient: {
    select: {
      profile: {
        select: { userId: true, displayName: true, jobTitle: true, photoKey: true },
      },
    },
  },
} satisfies Prisma.RecognitionPostSelect;

export type RecognitionRow = Prisma.RecognitionPostGetPayload<{
  select: typeof postSelect;
}>;

export async function listApprovedRecognition(
  page: PageRequest,
): Promise<Paginated<RecognitionRow>> {
  const where: Prisma.RecognitionPostWhereInput = {
    moderation: "APPROVED",
    deletedAt: null,
  };
  const [items, total] = await Promise.all([
    db.recognitionPost.findMany({
      where,
      select: postSelect,
      orderBy: [{ isHighlighted: "desc" }, { publishedAt: "desc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.recognitionPost.count({ where }),
  ]);
  return {
    items: await localize("recognition", items, [
      nestedRelation("recognitionCategory", "category"),
    ]),
    meta: buildPageMeta(page, total),
  };
}

export function listPendingRecognition(): Promise<RecognitionRow[]> {
  return db.recognitionPost.findMany({
    where: { moderation: "PENDING", deletedAt: null },
    select: postSelect,
    orderBy: { createdAt: "asc" },
  });
}

export function listOwnPendingRecognition(userId: string): Promise<RecognitionRow[]> {
  return db.recognitionPost.findMany({
    where: { authorId: userId, moderation: { not: "APPROVED" }, deletedAt: null },
    select: postSelect,
    orderBy: { createdAt: "desc" },
    take: 10,
  });
}

export function listRecipientOptions() {
  return db.employeeProfile.findMany({
    where: { user: { status: "ACTIVE", deletedAt: null } },
    select: { userId: true, displayName: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}

/** Approved recognition a colleague received, newest first (profile page). */
export async function listRecognitionReceived(
  recipientId: string,
  take = 6,
): Promise<RecognitionRow[]> {
  const rows = await db.recognitionPost.findMany({
    where: { recipientId, moderation: "APPROVED", deletedAt: null },
    select: postSelect,
    orderBy: { publishedAt: "desc" },
    take,
  });
  return localize("recognition", rows, [
    nestedRelation("recognitionCategory", "category"),
  ]);
}

export interface RecognitionCategoryRow {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  _count: { posts: number };
}

/** Categories for the form (active only) or the HR management page (all). */
export async function listRecognitionCategories(
  options: { includeInactive?: boolean } = {},
): Promise<RecognitionCategoryRow[]> {
  const rows = await db.recognitionCategory.findMany({
    where: options.includeInactive ? {} : { isActive: true },
    select: {
      id: true,
      name: true,
      sortOrder: true,
      isActive: true,
      _count: { select: { posts: true } },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  // HR manages the names as written; the form shows them in the reader's language.
  return options.includeInactive ? rows : localize("recognitionCategory", rows);
}
