import type { PermissionKey } from "./permissions";

/** Pure, framework-free authorisation core. No DB or request access here. */

export interface RoleAssignment {
  key: string;
  /** `null` = company-wide assignment; a department id = scoped to that department. */
  departmentId: string | null;
  /** Permission keys granted by this role (loaded from the database). */
  permissions: readonly string[];
}

export interface Principal {
  userId: string;
  departmentId: string | null;
  locationId: string | null;
  roles: readonly RoleAssignment[];
  /** Union of every role's permissions. */
  permissions: ReadonlySet<string>;
}

export type AudienceRule =
  | { type: "ALL" }
  | { type: "DEPARTMENT"; departmentId?: string | null }
  | { type: "LOCATION"; locationId?: string | null }
  | { type: "ROLE"; roleKey?: string | null };

export class ForbiddenError extends Error {
  readonly permission: PermissionKey;

  constructor(permission: PermissionKey) {
    super(`Forbidden: missing permission "${permission}"`);
    this.name = "ForbiddenError";
    this.permission = permission;
  }
}

/** Builds a principal from role assignments, deriving the permission union. */
export function buildPrincipal(input: Omit<Principal, "permissions">): Principal {
  const permissions = new Set(input.roles.flatMap((role) => [...role.permissions]));
  return { ...input, permissions };
}

/** True when the principal holds the permission (through any role). */
export function can(principal: Principal, permission: PermissionKey): boolean {
  return principal.permissions.has(permission);
}

/**
 * True when the permission applies to `departmentId`: either it is granted by
 * an unscoped role, or by a role scoped to that same department.
 */
export function canInDepartment(
  principal: Principal,
  permission: PermissionKey,
  departmentId: string,
): boolean {
  return principal.roles.some(
    (assignment) =>
      assignment.permissions.includes(permission) &&
      (assignment.departmentId === null || assignment.departmentId === departmentId),
  );
}

/** Throws `ForbiddenError` when the principal lacks the permission. */
export function authorize(principal: Principal, permission: PermissionKey): void {
  if (!can(principal, permission)) {
    throw new ForbiddenError(permission);
  }
}

/**
 * Audience targeting shared by news, events, documents and service links.
 * An empty rule list means "everyone".
 */
export function isInAudience(
  principal: Principal,
  rules: readonly AudienceRule[],
): boolean {
  if (rules.length === 0) return true;

  return rules.some((rule) => {
    switch (rule.type) {
      case "ALL":
        return true;
      case "DEPARTMENT":
        return rule.departmentId != null && rule.departmentId === principal.departmentId;
      case "LOCATION":
        return rule.locationId != null && rule.locationId === principal.locationId;
      case "ROLE":
        return (
          rule.roleKey != null &&
          principal.roles.some((assignment) => assignment.key === rule.roleKey)
        );
      default:
        return false;
    }
  });
}
