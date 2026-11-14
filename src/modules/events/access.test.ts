import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import {
  canAccessEventManagement,
  canManageEvent,
  manageableEventDepartmentIds,
} from "./access";

const base = { userId: "u1", departmentId: "ops", locationId: null };

const employee = buildPrincipal({
  ...base,
  roles: [{ key: "employee", departmentId: null, permissions: ["events:view"] }],
});
const opsManager = buildPrincipal({
  ...base,
  roles: [
    {
      key: "department_manager",
      departmentId: "ops",
      permissions: ["events:manage_department"],
    },
  ],
});
const comms = buildPrincipal({
  ...base,
  roles: [
    { key: "communications_team", departmentId: null, permissions: ["events:manage"] },
  ],
});

describe("event access", () => {
  it("keeps ordinary employees out of event management", () => {
    expect(canAccessEventManagement(employee)).toBe(false);
    expect(canManageEvent(employee, { organiserId: "u1", departmentId: null })).toBe(
      false,
    );
  });

  it("lets department managers manage only their department's events", () => {
    expect(canManageEvent(opsManager, { organiserId: "x", departmentId: "ops" })).toBe(
      true,
    );
    expect(canManageEvent(opsManager, { organiserId: "x", departmentId: "hr" })).toBe(
      false,
    );
    expect(manageableEventDepartmentIds(opsManager)).toEqual(["ops"]);
  });

  it("gives company-wide managers unrestricted access", () => {
    expect(canManageEvent(comms, { organiserId: "x", departmentId: "hr" })).toBe(true);
    expect(manageableEventDepartmentIds(comms)).toBeNull();
  });
});
