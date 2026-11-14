import "server-only";
import { writeAudit } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { generateTemporaryPassword } from "@/lib/auth/temporary-password";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import type { CreateUserInput, UpdateUserInput } from "./schemas";

export class DuplicateEmailError extends Error {
  constructor() {
    super("E-mail already in use");
    this.name = "DuplicateEmailError";
  }
}

export class SelfLockoutError extends Error {
  constructor() {
    super("Administrators cannot remove their own access");
    this.name = "SelfLockoutError";
  }
}

function assertCanManageUsers(principal: Principal): void {
  if (!can(principal, "employees:manage")) throw new ForbiddenError("employees:manage");
}

/** Assigning roles is a privilege escalation path: only admin:roles may change them. */
function assertCanAssignRoles(principal: Principal): void {
  if (!can(principal, "admin:roles")) throw new ForbiddenError("admin:roles");
}

function profileData(input: CreateUserInput | UpdateUserInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    displayName: `${input.firstName} ${input.lastName}`,
    jobTitle: input.jobTitle,
    employeeNo: input.employeeNo,
    departmentId: input.departmentId,
    locationId: input.locationId,
    managerId: input.managerId,
    phoneExt: input.phoneExt,
    birthDate: input.birthDate,
    hireDate: input.hireDate,
  };
}

async function roleRows(input: CreateUserInput | UpdateUserInput) {
  const roles = await db.role.findMany({
    where: { key: { in: input.roles } },
    select: { id: true, key: true },
  });
  return roles.map((role) => ({
    roleId: role.id,
    departmentId:
      role.key === "department_manager"
        ? (input.managedDepartmentId ?? input.departmentId)
        : null,
  }));
}

/** Creates the user with a temporary password returned once to the administrator. */
export async function createUser(
  principal: Principal,
  input: CreateUserInput,
): Promise<{ id: string; temporaryPassword: string }> {
  assertCanManageUsers(principal);
  const assignsElevatedRoles = input.roles.some((key) => key !== "employee");
  if (assignsElevatedRoles) assertCanAssignRoles(principal);

  const existing = await db.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) throw new DuplicateEmailError();

  const temporaryPassword = generateTemporaryPassword();
  const user = await db.user.create({
    data: {
      email: input.email,
      passwordHash: await hashPassword(temporaryPassword),
      status: "ACTIVE",
      mustChangePassword: true,
      profile: { create: profileData(input) },
      roles: { create: await roleRows(input) },
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "user.create",
    entityType: "User",
    entityId: user.id,
    metadata: { email: input.email, roles: input.roles },
  });
  return { id: user.id, temporaryPassword };
}

export async function updateUser(
  principal: Principal,
  input: UpdateUserInput,
): Promise<void> {
  assertCanManageUsers(principal);
  const existing = await db.user.findFirst({
    where: { id: input.userId, deletedAt: null },
    select: {
      status: true,
      roles: { select: { departmentId: true, role: { select: { key: true } } } },
    },
  });
  if (!existing) throw new Error("User not found");

  const before = existing.roles
    .map((r) => `${r.role.key}:${r.departmentId ?? ""}`)
    .sort();
  const nextRows = await roleRows(input);
  const keysById = new Map(
    (await db.role.findMany({ select: { id: true, key: true } })).map((role) => [
      role.id,
      role.key,
    ]),
  );
  const after = nextRows
    .map((r) => `${keysById.get(r.roleId)}:${r.departmentId ?? ""}`)
    .sort();
  const rolesChanged = before.join("|") !== after.join("|");
  if (rolesChanged) assertCanAssignRoles(principal);

  if (input.userId === principal.userId) {
    const keepsAdmin =
      input.roles.includes("system_admin") ||
      !before.some((r) => r.startsWith("system_admin:"));
    if (input.status !== "ACTIVE" || !keepsAdmin) throw new SelfLockoutError();
  }

  await db.$transaction([
    db.employeeProfile.upsert({
      where: { userId: input.userId },
      update: profileData(input),
      create: { ...profileData(input), userId: input.userId },
    }),
    db.user.update({ where: { id: input.userId }, data: { status: input.status } }),
    ...(rolesChanged
      ? [
          db.userRole.deleteMany({ where: { userId: input.userId } }),
          db.userRole.createMany({
            data: nextRows.map((row) => ({
              ...row,
              userId: input.userId,
              assignedById: principal.userId,
            })),
          }),
        ]
      : []),
  ]);

  await writeAudit({
    actorId: principal.userId,
    action: "user.update",
    entityType: "User",
    entityId: input.userId,
  });
  if (existing.status !== input.status) {
    await writeAudit({
      actorId: principal.userId,
      action: "user.status_change",
      entityType: "User",
      entityId: input.userId,
      metadata: { from: existing.status, to: input.status },
    });
  }
  if (rolesChanged) {
    await writeAudit({
      actorId: principal.userId,
      action: "role.assign",
      entityType: "User",
      entityId: input.userId,
      metadata: { before, after },
    });
  }
}

/** Issues a new temporary password, clears lockouts and forces a change at next login. */
export async function resetUserPassword(
  principal: Principal,
  userId: string,
): Promise<string> {
  assertCanManageUsers(principal);
  const temporaryPassword = generateTemporaryPassword();
  await db.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      failedLogins: 0,
      lockedUntil: null,
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "auth.password.reset_by_admin",
    entityType: "User",
    entityId: userId,
  });
  return temporaryPassword;
}
