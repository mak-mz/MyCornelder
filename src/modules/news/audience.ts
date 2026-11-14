import type { Principal } from "@/modules/authorization/policy";

/**
 * Prisma `where` fragment selecting content the principal is in the audience
 * of. Shared shape for Article, Event and ServiceLink audiences:
 * no rules = everyone; otherwise any matching rule grants access.
 */
export interface AudienceWhere {
  OR: Array<Record<string, unknown>>;
}

export interface AudienceWhereOptions {
  /** Relation name on the parent model. */
  relation?: string;
  /** Some relations (document access rules, service visibility) carry no location. */
  withLocation?: boolean;
}

export function audienceWhere(
  principal: Principal,
  relationOrOptions: string | AudienceWhereOptions = "audiences",
): AudienceWhere {
  const options: AudienceWhereOptions =
    typeof relationOrOptions === "string"
      ? { relation: relationOrOptions }
      : relationOrOptions;
  const relation = options.relation ?? "audiences";
  const withLocation = options.withLocation ?? true;
  const roleKeys = principal.roles.map((role) => role.key);
  return {
    OR: [
      { [relation]: { none: {} } },
      { [relation]: { some: { type: "ALL" } } },
      ...(principal.departmentId
        ? [
            {
              [relation]: {
                some: { type: "DEPARTMENT", departmentId: principal.departmentId },
              },
            },
          ]
        : []),
      ...(withLocation && principal.locationId
        ? [
            {
              [relation]: {
                some: { type: "LOCATION", locationId: principal.locationId },
              },
            },
          ]
        : []),
      ...(roleKeys.length > 0
        ? [{ [relation]: { some: { type: "ROLE", roleKey: { in: roleKeys } } } }]
        : []),
    ],
  };
}

export type AudienceMode = "all" | "department" | "location" | "role";

export interface AudienceSelection {
  mode: AudienceMode;
  departmentIds: string[];
  locationIds: string[];
  roleKeys: string[];
}

/** Rows to insert for an audience selection (empty for "all"). */
export function audienceRows(selection: AudienceSelection): Array<{
  type: "ALL" | "DEPARTMENT" | "LOCATION" | "ROLE";
  departmentId?: string;
  locationId?: string;
  roleKey?: string;
}> {
  switch (selection.mode) {
    case "department":
      return selection.departmentIds.map((departmentId) => ({
        type: "DEPARTMENT",
        departmentId,
      }));
    case "location":
      return selection.locationIds.map((locationId) => ({
        type: "LOCATION",
        locationId,
      }));
    case "role":
      return selection.roleKeys.map((roleKey) => ({ type: "ROLE", roleKey }));
    default:
      return [];
  }
}

/** Reverse of `audienceRows`, for pre-filling the editor. */
export function audienceSelectionFromRows(
  rows: ReadonlyArray<{
    type: string;
    departmentId: string | null;
    locationId: string | null;
    roleKey: string | null;
  }>,
): AudienceSelection {
  const first = rows[0];
  const mode: AudienceMode =
    !first || first.type === "ALL"
      ? "all"
      : first.type === "DEPARTMENT"
        ? "department"
        : first.type === "LOCATION"
          ? "location"
          : "role";
  return {
    mode,
    departmentIds: rows.flatMap((row) => (row.departmentId ? [row.departmentId] : [])),
    locationIds: rows.flatMap((row) => (row.locationId ? [row.locationId] : [])),
    roleKeys: rows.flatMap((row) => (row.roleKey ? [row.roleKey] : [])),
  };
}
