import { type ImportColumnKey, type ImportRow, normalizeText } from "./parse";

const BASE_ROLE = "employee";

export interface ImportLookups {
  departments: readonly { id: string; name: string; slug: string }[];
  locations: readonly { id: string; name: string }[];
  roles: readonly { key: string; name: string }[];
  /** Every account by lower-case e-mail, including soft-deleted ones. */
  existingUsers: ReadonlyMap<string, { id: string; deleted: boolean }>;
  /** Whether the importing administrator holds `admin:roles`. */
  canAssignRoles: boolean;
}

export type PlanErrorCode =
  | "unknown_department"
  | "unknown_location"
  | "unknown_manager"
  | "unknown_role"
  | "roles_forbidden"
  | "self_manager"
  | "deleted_account";

export interface PlanError {
  field: ImportColumnKey;
  code: PlanErrorCode;
}

export interface PlannedRow {
  row: ImportRow;
  action: "create" | "update" | "error";
  /** Existing account for updates. */
  userId: string | null;
  departmentId: string | null;
  locationId: string | null;
  /** Roles for new accounts; updates keep the person's current roles. */
  roleKeys: string[];
  errors: PlanError[];
}

function indexBy<T>(items: readonly T[], keys: (item: T) => string[]): Map<string, T> {
  return new Map(
    items.flatMap((item) => keys(item).map((key) => [normalizeText(key), item])),
  );
}

/**
 * Matches each parsed row to existing records. Pure: the caller loads the
 * lookups, so every rule here is unit-tested.
 */
export function resolveImport(
  rows: readonly ImportRow[],
  lookups: ImportLookups,
): PlannedRow[] {
  const departments = indexBy(lookups.departments, (d) => [d.name, d.slug]);
  const locations = indexBy(lookups.locations, (l) => [l.name]);
  const roles = indexBy(lookups.roles, (r) => [r.name, r.key]);
  const emailsInFile = new Set(rows.map((row) => row.email));

  return rows.map((row) => {
    const errors: PlanError[] = [];
    const existing = lookups.existingUsers.get(row.email);
    if (existing?.deleted) errors.push({ field: "email", code: "deleted_account" });

    const department = row.department
      ? departments.get(normalizeText(row.department))
      : null;
    if (row.department && !department) {
      errors.push({ field: "department", code: "unknown_department" });
    }
    const location = row.location ? locations.get(normalizeText(row.location)) : null;
    if (row.location && !location)
      errors.push({ field: "location", code: "unknown_location" });

    if (row.managerEmail === row.email) {
      errors.push({ field: "managerEmail", code: "self_manager" });
    } else if (row.managerEmail) {
      const manager = lookups.existingUsers.get(row.managerEmail);
      const known = (manager && !manager.deleted) || emailsInFile.has(row.managerEmail);
      if (!known) errors.push({ field: "managerEmail", code: "unknown_manager" });
    }

    const resolvedRoles = row.roles.map((name) => roles.get(normalizeText(name))?.key);
    if (resolvedRoles.some((key) => !key)) {
      errors.push({ field: "roles", code: "unknown_role" });
    }
    const roleKeys = [
      ...new Set([
        BASE_ROLE,
        ...resolvedRoles.filter((key): key is string => Boolean(key)),
      ]),
    ];
    const isNew = !existing;
    if (isNew && !lookups.canAssignRoles && roleKeys.some((key) => key !== BASE_ROLE)) {
      errors.push({ field: "roles", code: "roles_forbidden" });
    }

    const action = errors.length > 0 ? "error" : isNew ? "create" : "update";
    return {
      row,
      action,
      userId: existing?.id ?? null,
      departmentId: department?.id ?? null,
      locationId: location?.id ?? null,
      roleKeys,
      errors,
    };
  });
}
