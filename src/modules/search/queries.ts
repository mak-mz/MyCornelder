import { englishTextMatches, localize } from "@/modules/translations/service";
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type Principal, can } from "@/modules/authorization/policy";
import { documentAccessWhere } from "@/modules/documents/access";
import { audienceWhere } from "@/modules/news/audience";
import { searchPulse } from "@/modules/pulse/search";

export const SEARCH_MIN_LENGTH = 2;
const PER_SOURCE = 6;

export interface SearchHit {
  kind: "news" | "document" | "person" | "event" | "post" | "community";
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
  date: Date | null;
}

const contains = (q: string) => ({ contains: q, mode: "insensitive" as const });

/**
 * Global search. Each source applies the same visibility rules as its own
 * module, so results never reveal content the user could not open directly.
 */
export async function globalSearch(
  principal: Principal,
  rawQuery: string,
): Promise<SearchHit[]> {
  const q = rawQuery.trim().slice(0, 100);
  if (q.length < SEARCH_MIN_LENGTH) return [];
  const now = new Date();
  const english = await englishTextMatches(["article", "document", "event"], q);
  const alsoIds = (type: "article" | "document" | "event") => {
    const ids = english.get(type) ?? [];
    return ids.length > 0 ? [{ id: { in: ids } }] : [];
  };

  const [rawNews, rawDocuments, people, rawEvents, pulse] = await Promise.all([
    can(principal, "news:view")
      ? db.article.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            publishedAt: { lte: now },
            ...audienceWhere(principal),
            AND: [
              {
                OR: [
                  { title: contains(q) },
                  { summary: contains(q) },
                  { body: contains(q) },
                  ...alsoIds("article"),
                ],
              },
            ],
          },
          select: { id: true, slug: true, title: true, summary: true, publishedAt: true },
          orderBy: { publishedAt: "desc" },
          take: PER_SOURCE,
        })
      : Promise.resolve([]),
    can(principal, "documents:view")
      ? db.document.findMany({
          where: {
            deletedAt: null,
            archivedAt: null,
            ...(documentAccessWhere(principal) as Prisma.DocumentWhereInput),
            AND: [
              {
                OR: [
                  { title: contains(q) },
                  { description: contains(q) },
                  ...alsoIds("document"),
                ],
              },
            ],
          },
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: "desc" },
          take: PER_SOURCE,
        })
      : Promise.resolve([]),
    can(principal, "directory:view")
      ? db.employeeProfile.findMany({
          where: {
            user: { status: "ACTIVE", deletedAt: null },
            OR: [
              { displayName: contains(q) },
              { jobTitle: contains(q) },
              { skills: { has: q.toLowerCase() } },
            ],
          },
          select: { userId: true, displayName: true, jobTitle: true },
          orderBy: { lastName: "asc" },
          take: PER_SOURCE,
        })
      : Promise.resolve([]),
    can(principal, "events:view")
      ? db.event.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            ...audienceWhere(principal),
            AND: [
              {
                OR: [
                  { title: contains(q) },
                  { description: contains(q) },
                  ...alsoIds("event"),
                ],
              },
            ],
          },
          select: {
            id: true,
            slug: true,
            title: true,
            locationText: true,
            startsAt: true,
          },
          orderBy: { startsAt: "desc" },
          take: PER_SOURCE,
        })
      : Promise.resolve([]),
    searchPulse(principal, q),
  ]);
  const [news, documents, events] = await Promise.all([
    localize("article", rawNews),
    localize("document", rawDocuments),
    localize("event", rawEvents),
  ]);

  return [
    ...news.map<SearchHit>((a) => ({
      kind: "news",
      id: a.id,
      title: a.title,
      subtitle: a.summary,
      href: `/news/${a.slug}`,
      date: a.publishedAt,
    })),
    ...documents.map<SearchHit>((d) => ({
      kind: "document",
      id: d.id,
      title: d.title,
      subtitle: d.description,
      href: `/documents/${d.slug}`,
      date: d.updatedAt,
    })),
    ...people.map<SearchHit>((p) => ({
      kind: "person",
      id: p.userId,
      title: p.displayName,
      subtitle: p.jobTitle,
      href: `/directory/${p.userId}`,
      date: null,
    })),
    ...events.map<SearchHit>((e) => ({
      kind: "event",
      id: e.id,
      title: e.title,
      subtitle: e.locationText,
      href: `/events/${e.slug}`,
      date: e.startsAt,
    })),
    ...pulse,
  ];
}
