import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { localize } from "@/modules/translations/service";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";

const postSelect = {
  id: true,
  kind: true,
  title: true,
  body: true,
  moderation: true,
  publishedAt: true,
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
      orderBy: { publishedAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.recognitionPost.count({ where }),
  ]);
  return {
    items: await localize("recognition", items),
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
