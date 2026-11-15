import "server-only";
import { db } from "@/lib/db";
import { localize, localizeOne } from "@/modules/translations/service";

export interface DepartmentListItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  head: { userId: string; displayName: string; jobTitle: string | null } | null;
  memberCount: number;
}

export async function listDepartments(): Promise<DepartmentListItem[]> {
  const source = await db.department.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      head: {
        select: {
          profile: {
            select: { userId: true, displayName: true, jobTitle: true, photoKey: true },
          },
        },
      },
      _count: {
        select: { members: { where: { user: { status: "ACTIVE", deletedAt: null } } } },
      },
    },
  });
  const rows = await localize("department", source);
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    head: row.head?.profile ?? null,
    memberCount: row._count.members,
  }));
}

const memberSelect = {
  userId: true,
  displayName: true,
  photoKey: true,
  jobTitle: true,
  phoneExt: true,
  user: { select: { email: true } },
} as const;

export async function getDepartmentBySlug(slug: string) {
  const now = new Date();
  const department = await db.department.findFirst({
    where: { slug, isActive: true },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      email: true,
      phoneExt: true,
      parent: { select: { slug: true, name: true } },
      children: {
        where: { isActive: true },
        select: { slug: true, name: true },
        orderBy: { sortOrder: "asc" },
      },
      head: { select: { profile: { select: memberSelect } } },
      members: {
        where: { user: { status: "ACTIVE", deletedAt: null } },
        select: memberSelect,
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      },
      articles: {
        where: { status: "PUBLISHED", deletedAt: null, publishedAt: { lte: now } },
        select: { id: true, slug: true, title: true, summary: true, publishedAt: true },
        orderBy: { publishedAt: "desc" },
        take: 5,
      },
      documents: {
        where: { archivedAt: null, deletedAt: null },
        select: { id: true, slug: true, title: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
        take: 8,
      },
      events: {
        where: { status: "PUBLISHED", deletedAt: null, startsAt: { gte: now } },
        select: { id: true, slug: true, title: true, startsAt: true, locationText: true },
        orderBy: { startsAt: "asc" },
        take: 5,
      },
    },
  });
  if (!department) return null;
  const [localized, articles, documents, events] = await Promise.all([
    localizeOne("department", department),
    localize("article", department.articles),
    localize("document", department.documents),
    localize("event", department.events),
  ]);
  return { ...(localized ?? department), articles, documents, events };
}

export type DepartmentDetail = NonNullable<
  Awaited<ReturnType<typeof getDepartmentBySlug>>
>;
