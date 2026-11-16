import "server-only";
import { db } from "@/lib/db";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import type { Principal } from "@/modules/authorization/policy";
import type { Prisma } from "@/generated/prisma/client";
import { profilePhotoUrl } from "@/lib/photos";
import { localize } from "@/modules/translations/service";
import { visibleFields } from "./privacy";
import type { DirectorySort } from "./schemas";

export interface DirectoryFilters {
  q?: string;
  departmentId?: string;
  locationId?: string;
  sort?: DirectorySort;
}

export interface EmployeeSummary {
  userId: string;
  displayName: string;
  photoUrl: string | null;
  jobTitle: string | null;
  email: string;
  phoneExt: string | null;
  /** Only when the person shares it, or the viewer may see private fields. */
  mobilePhone: string | null;
  employeeNo: string | null;
  department: { id: string; name: string; slug: string } | null;
  location: { id: string; name: string } | null;
}

const summarySelect = {
  userId: true,
  displayName: true,
  photoKey: true,
  jobTitle: true,
  phoneExt: true,
  mobilePhone: true,
  employeeNo: true,
  showBirthday: true,
  showMobilePhone: true,
  showHireDate: true,
  user: { select: { email: true } },
  department: { select: { id: true, name: true, slug: true } },
  location: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeProfileSelect;

function toSummary(
  row: Prisma.EmployeeProfileGetPayload<{ select: typeof summarySelect }>,
  viewer: Principal,
) {
  return {
    userId: row.userId,
    displayName: row.displayName,
    photoUrl: profilePhotoUrl(row.userId, row.photoKey),
    jobTitle: row.jobTitle,
    email: row.user.email,
    phoneExt: row.phoneExt,
    mobilePhone: visibleFields(row, viewer).mobilePhone ? row.mobilePhone : null,
    employeeNo: row.employeeNo,
    department: row.department,
    location: row.location,
  } satisfies EmployeeSummary;
}

function buildWhere(filters: DirectoryFilters): Prisma.EmployeeProfileWhereInput {
  const q = filters.q?.trim();
  return {
    user: { status: "ACTIVE", deletedAt: null },
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.locationId ? { locationId: filters.locationId } : {}),
    ...(q
      ? {
          OR: [
            { displayName: { contains: q, mode: "insensitive" } },
            { jobTitle: { contains: q, mode: "insensitive" } },
            { skills: { has: q.toLowerCase() } },
            { department: { name: { contains: q, mode: "insensitive" } } },
            { user: { email: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
}

/** Surname order, or employee number (people without one last). */
function directoryOrder(
  sort: DirectorySort = "surname",
): Prisma.EmployeeProfileOrderByWithRelationInput[] {
  const byName: Prisma.EmployeeProfileOrderByWithRelationInput[] = [
    { lastName: "asc" },
    { firstName: "asc" },
  ];
  return sort === "employeeNo"
    ? [{ employeeNo: { sort: "asc", nulls: "last" } }, ...byName]
    : byName;
}

export async function searchEmployees(
  filters: DirectoryFilters,
  page: PageRequest,
  viewer: Principal,
): Promise<Paginated<EmployeeSummary>> {
  const where = buildWhere(filters);
  const [rows, total] = await Promise.all([
    db.employeeProfile.findMany({
      where,
      select: summarySelect,
      orderBy: directoryOrder(filters.sort),
      skip: page.skip,
      take: page.take,
    }),
    db.employeeProfile.count({ where }),
  ]);
  return {
    items: rows.map((row) => toSummary(row, viewer)),
    meta: buildPageMeta(page, total),
  };
}

export interface PersonLink {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
}

function toPersonLink(person: {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoKey: string | null;
}): PersonLink {
  return {
    userId: person.userId,
    displayName: person.displayName,
    jobTitle: person.jobTitle,
    photoUrl: profilePhotoUrl(person.userId, person.photoKey),
  };
}

export interface EmployeeDetail extends EmployeeSummary {
  firstName: string;
  lastName: string;
  bio: string | null;
  skills: string[];
  interests: string[];
  mobilePhone: string | null;
  birthDate: Date | null;
  hireDate: Date | null;
  manager: PersonLink | null;
  reports: PersonLink[];
  /** Departments this person heads; one person can head several. */
  leads: { slug: string; name: string }[];
}

/** Loads a profile with privacy rules applied for the viewer. */
export async function getEmployeeDetail(
  userId: string,
  viewer: Principal,
): Promise<EmployeeDetail | null> {
  const row = await db.employeeProfile.findFirst({
    where: { userId, user: { status: "ACTIVE", deletedAt: null } },
    select: {
      ...summarySelect,
      firstName: true,
      lastName: true,
      bio: true,
      skills: true,
      interests: true,
      mobilePhone: true,
      birthDate: true,
      hireDate: true,
      showBirthday: true,
      showMobilePhone: true,
      showHireDate: true,
      manager: {
        select: {
          profile: {
            select: { userId: true, displayName: true, jobTitle: true, photoKey: true },
          },
        },
      },
      user: {
        select: {
          email: true,
          managedReports: {
            where: { user: { status: "ACTIVE", deletedAt: null } },
            select: { userId: true, displayName: true, jobTitle: true, photoKey: true },
            orderBy: { lastName: "asc" },
          },
          headOfDepartments: {
            where: { isActive: true },
            select: { id: true, slug: true, name: true },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          },
        },
      },
    },
  });
  if (!row) return null;

  const visibility = visibleFields(row, viewer);
  const leads = await localize("department", row.user.headOfDepartments);
  return {
    ...toSummary(row, viewer),
    firstName: row.firstName,
    lastName: row.lastName,
    bio: row.bio,
    skills: row.skills,
    interests: row.interests,
    mobilePhone: visibility.mobilePhone ? row.mobilePhone : null,
    birthDate: visibility.birthday ? row.birthDate : null,
    hireDate: visibility.hireDate ? row.hireDate : null,
    manager: row.manager?.profile ? toPersonLink(row.manager.profile) : null,
    reports: row.user.managedReports.map(toPersonLink),
    leads: leads.map((department) => ({ slug: department.slug, name: department.name })),
  };
}

export interface OwnProfile {
  displayName: string;
  photoUrl: string | null;
  phoneExt: string | null;
  mobilePhone: string | null;
  bio: string | null;
  skills: string[];
  interests: string[];
  showBirthday: boolean;
  showMobilePhone: boolean;
  showHireDate: boolean;
  locale: string;
}

export async function getOwnProfile(userId: string): Promise<OwnProfile | null> {
  const row = await db.employeeProfile.findUnique({
    where: { userId },
    select: {
      displayName: true,
      photoKey: true,
      phoneExt: true,
      mobilePhone: true,
      bio: true,
      skills: true,
      interests: true,
      showBirthday: true,
      showMobilePhone: true,
      showHireDate: true,
      user: { select: { locale: true } },
    },
  });
  if (!row) return null;
  const { user, photoKey, ...profile } = row;
  return { ...profile, photoUrl: profilePhotoUrl(userId, photoKey), locale: user.locale };
}

export function listDepartmentOptions() {
  return db.department.findMany({
    where: { isActive: true },
    select: { id: true, name: true, slug: true },
    orderBy: { sortOrder: "asc" },
  });
}

export function listLocationOptions() {
  return db.location.findMany({
    where: { isActive: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
