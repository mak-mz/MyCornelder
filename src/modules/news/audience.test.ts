import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import { audienceRows, audienceSelectionFromRows, audienceWhere } from "./audience";

const principal = buildPrincipal({
  userId: "u1",
  departmentId: "dep-ops",
  locationId: null,
  roles: [{ key: "employee", departmentId: null, permissions: [] }],
});

describe("audienceWhere", () => {
  it("includes untargeted, ALL, own department and own roles, but no location without one", () => {
    const where = audienceWhere(principal);
    expect(where.OR).toEqual([
      { audiences: { none: {} } },
      { audiences: { some: { type: "ALL" } } },
      { audiences: { some: { type: "DEPARTMENT", departmentId: "dep-ops" } } },
      { audiences: { some: { type: "ROLE", roleKey: { in: ["employee"] } } } },
    ]);
  });

  it("omits the location clause when the relation has none", () => {
    const located = { ...principal, locationId: "beira" };
    const where = audienceWhere(located, {
      relation: "accessRules",
      withLocation: false,
    });
    expect(JSON.stringify(where)).not.toContain("LOCATION");
    expect(JSON.stringify(audienceWhere(located))).toContain("LOCATION");
  });

  it("uses the given relation name", () => {
    expect(JSON.stringify(audienceWhere(principal, "visibility"))).toContain(
      '"visibility"',
    );
  });
});

describe("audienceRows / audienceSelectionFromRows", () => {
  it("round-trips a department selection", () => {
    const rows = audienceRows({
      mode: "department",
      departmentIds: ["a", "b"],
      locationIds: [],
      roleKeys: [],
    });
    expect(rows).toEqual([
      { type: "DEPARTMENT", departmentId: "a" },
      { type: "DEPARTMENT", departmentId: "b" },
    ]);
    const selection = audienceSelectionFromRows(
      rows.map((row) => ({
        type: row.type,
        departmentId: row.departmentId ?? null,
        locationId: null,
        roleKey: null,
      })),
    );
    expect(selection).toEqual({
      mode: "department",
      departmentIds: ["a", "b"],
      locationIds: [],
      roleKeys: [],
    });
  });

  it("maps 'all' to no rows and no rows back to 'all'", () => {
    expect(
      audienceRows({ mode: "all", departmentIds: ["x"], locationIds: [], roleKeys: [] }),
    ).toEqual([]);
    expect(audienceSelectionFromRows([]).mode).toBe("all");
  });
});
