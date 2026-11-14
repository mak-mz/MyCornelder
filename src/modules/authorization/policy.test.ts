import { describe, expect, it } from "vitest";
import {
  type Principal,
  authorize,
  buildPrincipal,
  can,
  canInDepartment,
  isInAudience,
} from "./policy";

const employee: Principal = buildPrincipal({
  userId: "u1",
  departmentId: "ops",
  locationId: "beira",
  roles: [
    { key: "employee", departmentId: null, permissions: ["news:view", "documents:view"] },
  ],
});

const opsManager: Principal = buildPrincipal({
  userId: "u2",
  departmentId: "ops",
  locationId: "beira",
  roles: [
    { key: "employee", departmentId: null, permissions: ["news:view"] },
    {
      key: "department_manager",
      departmentId: "ops",
      permissions: ["news:manage_department"],
    },
  ],
});

describe("buildPrincipal", () => {
  it("derives the permission union from every role", () => {
    expect(opsManager.permissions).toEqual(
      new Set(["news:view", "news:manage_department"]),
    );
  });
});

describe("can", () => {
  it("returns true when the principal holds the permission", () => {
    expect(can(employee, "news:view")).toBe(true);
  });

  it("returns false when the permission is missing", () => {
    expect(can(employee, "news:publish")).toBe(false);
  });
});

describe("canInDepartment", () => {
  it("allows a department-scoped permission inside that department", () => {
    expect(canInDepartment(opsManager, "news:manage_department", "ops")).toBe(true);
  });

  it("denies the same permission for another department", () => {
    expect(canInDepartment(opsManager, "news:manage_department", "finance")).toBe(false);
  });

  it("allows an unscoped role assignment everywhere", () => {
    const comms = buildPrincipal({
      ...employee,
      roles: [
        { key: "communications_team", departmentId: null, permissions: ["news:publish"] },
      ],
    });
    expect(canInDepartment(comms, "news:publish", "finance")).toBe(true);
  });
});

describe("authorize", () => {
  it("throws a ForbiddenError naming the permission when denied", () => {
    expect(() => authorize(employee, "admin:access")).toThrowError(/admin:access/);
  });

  it("does not throw when allowed", () => {
    expect(() => authorize(employee, "news:view")).not.toThrow();
  });
});

describe("isInAudience", () => {
  it("matches ALL for any principal", () => {
    expect(isInAudience(employee, [{ type: "ALL" }])).toBe(true);
  });

  it("matches a department audience for members only", () => {
    const audience = [{ type: "DEPARTMENT" as const, departmentId: "ops" }];
    expect(isInAudience(employee, audience)).toBe(true);
    expect(isInAudience({ ...employee, departmentId: "hr" }, audience)).toBe(false);
  });

  it("matches a location audience", () => {
    expect(isInAudience(employee, [{ type: "LOCATION", locationId: "beira" }])).toBe(
      true,
    );
    expect(isInAudience(employee, [{ type: "LOCATION", locationId: "maputo" }])).toBe(
      false,
    );
  });

  it("matches a role audience", () => {
    expect(
      isInAudience(opsManager, [{ type: "ROLE", roleKey: "department_manager" }]),
    ).toBe(true);
    expect(isInAudience(employee, [{ type: "ROLE", roleKey: "hr_team" }])).toBe(false);
  });

  it("ignores rules with a missing target id", () => {
    expect(isInAudience(employee, [{ type: "DEPARTMENT", departmentId: null }])).toBe(
      false,
    );
  });

  it("treats an empty audience list as unrestricted", () => {
    expect(isInAudience(employee, [])).toBe(true);
  });
});
