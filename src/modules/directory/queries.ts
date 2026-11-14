import "server-only";
import { db } from "@/lib/db";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import type { Principal } from "@/modules/authorization/policy";
import type { Prisma } from "@/generated/prisma/client";
import { visibleFields } from "./privacy";

export interface DirectoryFilters {
  q?: string;
  departmentId?: string;
  locationId?: string;
}

export interface EmployeeSummary {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  email: string;
  phoneExt: string | null;
  department: { id: string; name: string; slug: string } | null;
  location: { id: string; name: string } | null;
}

const summarySelect = {
  userId: true,
  displayName: true,
  jobTitle: true,
  phoneExt: true,
  user: { select: { email: true } },
  department: { select: { id: true, name: true, slug: true } },
  location: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeProfileSelect;

function toSummary(
  row: Prisma.EmployeeProfileGetPayload<{ select: typeof summarySelect }>,
) {
  return {
    userId: row.userId,
    displayName: row.displayName,
    jobTitle: row.jobTitle,
    email: row.user.email,
    phoneExt: row.phoneExt,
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

export async function searchEmployees(
  filters: DirectoryFilters,
  page: PageRequest,
): Promise<Paginated<EmployeeSummary>> {
  const where = buildWhere(filters);
  const [rows, total] = await Promise.all([
    db.employeeProfile.findMany({
      where,
      select: summarySelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.employeeProfile.count({ where }),
  ]);
  return { items: rows.map(toSummary), meta: buildPageMeta(page, total) };
}

export interface EmployeeDetail extends EmployeeSummary {
  firstName: string;
  lastName: string;
  bio: string | null;
  skills: string[];
  mobilePhone: string | null;
  birthDate: Date | null;
  hireDate: Date | null;
  manager: { userId: string; displayName: string; jobTitle: string | null } | null;
  reports: { userId: string; displayName: string; jobTitle: string | null }[];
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
      mobilePhone: true,
      birthDate: true,
      hireDate: true,
      showBirthday: true,
      showMobilePhone: true,
      showHireDate: true,
      manager: {
        select: {
          profile: { select: { userId: true, displayName: true, jobTitle: true } },
        },
      },
      user: {
        select: {
          email: true,
          managedReports: {
            where: { user: { status: "ACTIVE", deletedAt: null } },
            select: { userId: true, displayName: true, jobTitle: true },
            orderBy: { lastName: "asc" },
          },
        },
      },
    },
  });
  if (!row) return null;

  const visibility = visibleFields(row, viewer);
  return {
    ...toSummary(row),
    firstName: row.firstName,
    lastName: row.lastName,
    bio: row.bio,
    skills: row.skills,
    mobilePhone: visibility.mobilePhone ? row.mobilePhone : null,
    birthDate: visibility.birthday ? row.birthDate : null,
    hireDate: visibility.hireDate ? row.hireDate : null,
    manager: row.manager?.profile ?? null,
    reports: row.user.managedReports,
  };
}

export interface OwnProfile {
  phoneExt: string | null;
  mobilePhone: string | null;
  bio: string | null;
  skills: string[];
  showBirthday: boolean;
  showMobilePhone: boolean;
  showHireDate: boolean;
  locale: string;
}

export async function getOwnProfile(userId: string): Promise<OwnProfile | null> {
  const row = await db.employeeProfile.findUnique({
    where: { userId },
    select: {
      phoneExt: true,
      mobilePhone: true,
      bio: true,
      skills: true,
      showBirthday: true,
      showMobilePhone: true,
      showHireDate: true,
      user: { select: { locale: true } },
    },
  });
  if (!row) return null;
  const { user, ...profile } = row;
  return { ...profile, locale: user.locale };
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
