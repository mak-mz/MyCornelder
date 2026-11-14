import "server-only";
import { cache } from "react";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { type Principal, buildPrincipal, can } from "@/modules/authorization/policy";

/** The signed-in user as needed by the UI shell, plus the authorisation principal. */
export interface CurrentUser {
  id: string;
  email: string;
  displayName: string;
  firstName: string;
  jobTitle: string | null;
  photoKey: string | null;
  department: { id: string; name: string; slug: string } | null;
  locale: string;
  /** Temporary password issued by an administrator; must be changed before use. */
  mustChangePassword: boolean;
  principal: Principal;
}

/** Clock skew tolerance when comparing the JWT `iat` with passwordChangedAt. */
const SESSION_SKEW_MS = 2000;

/**
 * Data Access Layer entry point. Reads the session cookie once per request and
 * loads the user with their roles and permissions from the database, so
 * permission changes take effect immediately (the JWT only carries the id).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await db.user.findFirst({
    where: { id: userId, status: "ACTIVE", deletedAt: null },
    select: {
      id: true,
      email: true,
      locale: true,
      mustChangePassword: true,
      passwordChangedAt: true,
      profile: {
        select: {
          displayName: true,
          firstName: true,
          jobTitle: true,
          photoKey: true,
          locationId: true,
          department: { select: { id: true, name: true, slug: true } },
        },
      },
      roles: {
        select: {
          departmentId: true,
          role: {
            select: {
              key: true,
              permissions: { select: { permission: { select: { key: true } } } },
            },
          },
        },
      },
    },
  });
  if (!user) return null;

  // Sessions issued before the last password change are no longer valid.
  const issuedAtMs = (session?.issuedAt ?? 0) * 1000;
  if (
    user.passwordChangedAt &&
    issuedAtMs + SESSION_SKEW_MS < user.passwordChangedAt.getTime()
  ) {
    return null;
  }

  const principal = buildPrincipal({
    userId: user.id,
    departmentId: user.profile?.department?.id ?? null,
    locationId: user.profile?.locationId ?? null,
    roles: user.roles.map((assignment) => ({
      key: assignment.role.key,
      departmentId: assignment.departmentId,
      permissions: assignment.role.permissions.map((entry) => entry.permission.key),
    })),
  });

  return {
    id: user.id,
    email: user.email,
    displayName: user.profile?.displayName ?? user.email,
    firstName: user.profile?.firstName ?? user.email,
    jobTitle: user.profile?.jobTitle ?? null,
    photoKey: user.profile?.photoKey ?? null,
    department: user.profile?.department ?? null,
    locale: user.locale,
    mustChangePassword: user.mustChangePassword,
    principal,
  };
});

/** Redirects to the login page when there is no active session. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Renders the `forbidden` boundary when the user lacks the permission. */
export async function requirePermission(permission: PermissionKey): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.principal, permission)) forbidden();
  return user;
}
