import "server-only";
import { db } from "@/lib/db";
import { profilePhotoUrl } from "@/lib/photos";
import { type OrgUnit, buildOrgTree } from "./org-tree";
import type { DepartmentKind, OrgPosition } from "./organogram";
import { localize, localizeOne } from "@/modules/translations/service";

export interface DepartmentListItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  head: {
    userId: string;
    displayName: string;
    jobTitle: string | null;
    photoUrl: string | null;
    phoneExt: string | null;
    email: string;
  } | null;
  memberCount: number;
  parentId: string | null;
  kind: DepartmentKind;
  isStaff: boolean;
  reportsTo: OrgPosition | null;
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
      parentId: true,
      kind: true,
      isStaff: true,
      reportsTo: true,
      head: {
        select: {
          email: true,
          profile: {
            select: {
              userId: true,
              displayName: true,
              jobTitle: true,
              photoKey: true,
              phoneExt: true,
            },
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
    head: row.head?.profile
      ? {
          userId: row.head.profile.userId,
          displayName: row.head.profile.displayName,
          jobTitle: row.head.profile.jobTitle,
          photoUrl: profilePhotoUrl(row.head.profile.userId, row.head.profile.photoKey),
          phoneExt: row.head.profile.phoneExt,
          email: row.head.email,
        }
      : null,
    memberCount: row._count.members,
    parentId: row.parentId,
    kind: row.kind,
    isStaff: row.isStaff,
    reportsTo: row.reportsTo,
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

/** Ids of a department and every active department below it. */
function subtreeIds(
  rootId: string,
  departments: readonly { id: string; parentId: string | null }[],
) {
  const ids = new Set([rootId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const d of departments) {
      if (d.parentId && ids.has(d.parentId) && !ids.has(d.id)) {
        ids.add(d.id);
        grew = true;
      }
    }
  }
  return [...ids];
}

/** The interactive org chart of one department: sub-units, brigades and people. */
export async function getOrgChart(rootId: string): Promise<OrgUnit | null> {
  const departments = await localize(
    "department",
    await db.department.findMany({
      where: { isActive: true },
      select: {
        id: true,
        slug: true,
        name: true,
        parentId: true,
        headId: true,
        sortOrder: true,
      },
    }),
  );
  const ids = subtreeIds(rootId, departments);
  const brigades = await db.brigade.findMany({
    where: { departmentId: { in: ids } },
    select: { id: true, departmentId: true, name: true, leaderId: true, sortOrder: true },
  });
  const leaders = [
    ...departments.filter((d) => ids.includes(d.id)).map((d) => d.headId),
    ...brigades.map((b) => b.leaderId),
  ].filter((id): id is string => id !== null);
  const profiles = await db.employeeProfile.findMany({
    where: {
      user: { status: "ACTIVE", deletedAt: null },
      OR: [
        { departmentId: { in: ids } },
        { brigadeId: { in: brigades.map((b) => b.id) } },
        { userId: { in: leaders } },
      ],
    },
    select: {
      userId: true,
      displayName: true,
      jobTitle: true,
      photoKey: true,
      departmentId: true,
      brigadeId: true,
    },
  });
  return buildOrgTree(rootId, {
    departments,
    brigades,
    people: profiles.map(({ photoKey, ...profile }) => ({
      ...profile,
      photoUrl: profilePhotoUrl(profile.userId, photoKey),
    })),
  });
}

export interface BrigadeAdmin {
  brigades: { id: string; name: string; leaderId: string | null; memberCount: number }[];
  /** People of the department and its sub-units who are free or in one of its brigades. */
  people: {
    userId: string;
    displayName: string;
    jobTitle: string | null;
    brigadeId: string | null;
  }[];
}

/** What the department's edit page needs to manage its brigades. */
export async function getBrigadeAdmin(departmentId: string): Promise<BrigadeAdmin> {
  const departments = await db.department.findMany({
    where: { isActive: true },
    select: { id: true, parentId: true },
  });
  const ids = subtreeIds(departmentId, departments);
  const brigades = await db.brigade.findMany({
    where: { departmentId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      leaderId: true,
      _count: { select: { members: true } },
    },
  });
  const people = await db.employeeProfile.findMany({
    where: {
      user: { status: "ACTIVE", deletedAt: null },
      departmentId: { in: ids },
      OR: [{ brigadeId: null }, { brigadeId: { in: brigades.map((b) => b.id) } }],
    },
    orderBy: [{ displayName: "asc" }],
    select: { userId: true, displayName: true, jobTitle: true, brigadeId: true },
  });
  return {
    brigades: brigades.map(({ _count, ...brigade }) => ({
      ...brigade,
      memberCount: _count.members,
    })),
    people,
  };
}
