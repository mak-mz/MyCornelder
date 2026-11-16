import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import { readableGroupWhere, visibleGroupWhere, visiblePostWhere } from "./access";

const employee = buildPrincipal({
  userId: "u1",
  departmentId: null,
  locationId: null,
  roles: [{ key: "employee", departmentId: null, permissions: ["pulse:view"] }],
});

const manager = buildPrincipal({
  userId: "u2",
  departmentId: null,
  locationId: null,
  roles: [
    {
      key: "communications_team",
      departmentId: null,
      permissions: ["pulse:view", "pulse:groups_manage"],
    },
  ],
});

describe("readableGroupWhere", () => {
  it("reads public groups and private groups the viewer actively belongs to", () => {
    expect(readableGroupWhere(employee)).toEqual({
      archivedAt: null,
      OR: [
        { visibility: "PUBLIC" },
        { members: { some: { userId: "u1", status: "ACTIVE" } } },
      ],
    });
  });

  it("lets community managers read every non-archived group", () => {
    expect(readableGroupWhere(manager)).toEqual({ archivedAt: null });
  });
});

describe("visibleGroupWhere", () => {
  it("also lists private groups the viewer is invited to (to accept)", () => {
    expect(visibleGroupWhere(employee)).toEqual({
      archivedAt: null,
      OR: [
        { visibility: "PUBLIC" },
        { members: { some: { userId: "u1", status: { in: ["ACTIVE", "INVITED"] } } } },
      ],
    });
  });
});

describe("visiblePostWhere", () => {
  it("hides deleted and moderated posts and needs a readable group, not an invitation", () => {
    expect(visiblePostWhere(employee)).toEqual({
      deletedAt: null,
      hiddenAt: null,
      OR: [{ groupId: null }, { group: readableGroupWhere(employee) }],
    });
  });
});
