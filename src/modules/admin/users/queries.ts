import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { UserStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { type PageRequest, buildPageMeta } from "@/lib/pagination";

export interface UserFilters {
  q?: string;
  status?: UserStatus;
  roleKey?: string;
}

export async function listUsers(filters: UserFilters, page: PageRequest) {
  const q = filters.q?.trim();
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.roleKey ? { roles: { some: { role: { key: filters.roleKey } } } } : {}),
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { profile: { displayName: { contains: q, mode: "insensitive" } } },
            { profile: { employeeNo: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        status: true,
        lastLoginAt: true,
        lockedUntil: true,
        profile: {
          select: {
            displayName: true,
            photoKey: true,
            jobTitle: true,
            department: { select: { name: true } },
          },
        },
        roles: { select: { role: { select: { key: true, name: true } } } },
      },
      orderBy: [{ profile: { lastName: "asc" } }, { email: "asc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.user.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}

export type UserListRow = Awaited<ReturnType<typeof listUsers>>["items"][number];

export function getUserForEdit(id: string) {
  return db.user.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      email: true,
      status: true,
      lastLoginAt: true,
      failedLogins: true,
      lockedUntil: true,
      createdAt: true,
      profile: {
        select: {
          firstName: true,
          displayName: true,
          photoKey: true,
          lastName: true,
          jobTitle: true,
          employeeNo: true,
          departmentId: true,
          locationId: true,
          managerId: true,
          phoneExt: true,
          birthDate: true,
          hireDate: true,
        },
      },
      roles: { select: { departmentId: true, role: { select: { key: true } } } },
    },
  });
}

export type UserForEdit = NonNullable<Awaited<ReturnType<typeof getUserForEdit>>>;

export function listManagerOptions() {
  return db.employeeProfile.findMany({
    where: { user: { status: "ACTIVE", deletedAt: null } },
    select: { userId: true, displayName: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}

export function listRoleOptions() {
  return db.role.findMany({
    select: { key: true, name: true, description: true },
    orderBy: { name: "asc" },
  });
}
