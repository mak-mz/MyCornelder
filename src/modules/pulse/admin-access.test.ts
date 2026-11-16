import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { canAdministerPulse, pulseAdminTabs } from "./admin-access";

function principal(permissions: PermissionKey[]) {
  return buildPrincipal({
    userId: "u1",
    departmentId: null,
    locationId: null,
    roles: [{ key: "employee", departmentId: null, permissions }],
  });
}

describe("pulseAdminTabs", () => {
  it("gives an ordinary employee no administration", () => {
    const employee = principal(["pulse:view", "pulse:post"]);
    expect(pulseAdminTabs(employee)).toEqual([]);
    expect(canAdministerPulse(employee)).toBe(false);
  });

  it("shows HR only what HR holds (communities and statistics)", () => {
    const hr = principal(["pulse:groups_create", "pulse:analytics", "ideas:review"]);
    expect(pulseAdminTabs(hr).map((tab) => tab.key)).toEqual(["analytics"]);
  });

  it("shows communications moderation, communities and statistics", () => {
    const comms = principal(["pulse:moderate", "pulse:groups_manage", "pulse:analytics"]);
    expect(pulseAdminTabs(comms).map((tab) => tab.key)).toEqual([
      "moderation",
      "communities",
      "analytics",
    ]);
  });

  it("shows the points tab to CdM Play managers", () => {
    expect(pulseAdminTabs(principal(["play:manage"])).map((tab) => tab.key)).toEqual([
      "points",
    ]);
  });
});
