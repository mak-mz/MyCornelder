import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type Principal, can } from "@/modules/authorization/policy";
import { PUBLIC_IDEA_STATUSES, canViewIdea, visibleIdeaWhere } from "./access";
import type { IdeaFilter } from "./schemas";
import { localizeExcept } from "@/modules/translations/service";

const IDEA_PAGE_SIZE = 30;

const listSelect = {
  id: true,
  reference: true,
  title: true,
  category: true,
  status: true,
  isAnonymous: true,
  createdAt: true,
  statusChangedAt: true,
  author: { select: { profile: { select: { userId: true, displayName: true } } } },
} satisfies Prisma.PulseIdeaSelect;

export type IdeaListRow = Prisma.PulseIdeaGetPayload<{ select: typeof listSelect }>;

/**
 * "public": outcomes shared with everyone; "mine": the viewer's own ideas
 * (anonymous ones are not linked to anybody, so they never appear here);
 * "review": every idea, for reviewers only.
 */
export async function listIdeas(
  principal: Principal,
  filter: IdeaFilter,
): Promise<IdeaListRow[]> {
  const scope: Prisma.PulseIdeaWhereInput =
    filter.view === "mine"
      ? { authorId: principal.userId }
      : filter.view === "review" && can(principal, "ideas:review")
        ? {}
        : { status: { in: [...PUBLIC_IDEA_STATUSES] } };
  const rows = await db.pulseIdea.findMany({
    where: {
      AND: [
        visibleIdeaWhere(principal),
        scope,
        filter.status ? { status: filter.status } : {},
        filter.category ? { category: filter.category } : {},
      ],
    },
    select: listSelect,
    orderBy:
      filter.view === "review" ? [{ createdAt: "asc" }] : [{ statusChangedAt: "desc" }],
    take: IDEA_PAGE_SIZE,
  });
  return localizeExcept("pulseIdea", rows, (row) => isOwnIdea(principal, row));
}

function isOwnIdea(principal: Principal, row: IdeaListRow): boolean {
  return row.author?.profile?.userId === principal.userId;
}

/** Ideas waiting for a first look, for the reviewer badge. */
export function countIdeasAwaitingReview(): Promise<number> {
  return db.pulseIdea.count({ where: { status: "SUBMITTED" } });
}

export async function getIdea(principal: Principal, ideaId: string) {
  const idea = await db.pulseIdea.findUnique({
    where: { id: ideaId },
    select: {
      ...listSelect,
      authorId: true,
      description: true,
      response: true,
      respondedBy: { select: { profile: { select: { displayName: true } } } },
      attachments: { select: { asset: { select: { id: true, kind: true } } } },
    },
  });
  if (!idea || !canViewIdea(principal, idea)) return null;
  // Authors and reviewers work on the idea in the words it was written in.
  const keepOriginal = isOwnIdea(principal, idea) || can(principal, "ideas:review");
  const [shown] = await localizeExcept("pulseIdea", [idea], () => keepOriginal);
  return shown ?? idea;
}

export type IdeaDetail = NonNullable<Awaited<ReturnType<typeof getIdea>>>;

/**
 * Storage follows content: an idea's attachment is served only to someone
 * who may see the idea. Media not attached to an idea is left to the caller.
 */
export async function canViewIdeaMedia(
  principal: Principal,
  assetId: string,
): Promise<boolean> {
  const links = await db.pulseIdeaAttachment.findMany({
    where: { assetId },
    select: { idea: { select: { status: true, authorId: true } } },
  });
  if (links.length === 0) return true;
  return links.some((link) => canViewIdea(principal, link.idea));
}
