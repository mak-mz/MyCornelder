import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import { visibleFields } from "./privacy";

const profile = {
  userId: "owner",
  showBirthday: false,
  showMobilePhone: false,
  showHireDate: true,
};

const colleague = buildPrincipal({
  userId: "other",
  departmentId: null,
  locationId: null,
  roles: [{ key: "employee", departmentId: null, permissions: ["directory:view"] }],
});

describe("visibleFields", () => {
  it("hides fields the owner has not opted into for ordinary colleagues", () => {
    expect(visibleFields(profile, colleague)).toEqual({
      birthday: false,
      mobilePhone: false,
      hireDate: true,
    });
  });

  it("shows everything to the owner", () => {
    const owner = { ...colleague, userId: "owner" };
    expect(visibleFields(profile, owner)).toEqual({
      birthday: true,
      mobilePhone: true,
      hireDate: true,
    });
  });

  it("shows everything to viewers with the private-fields permission", () => {
    const hr = buildPrincipal({
      ...colleague,
      roles: [
        {
          key: "hr_team",
          departmentId: null,
          permissions: ["directory:view_private_fields"],
        },
      ],
    });
    expect(visibleFields(profile, hr).mobilePhone).toBe(true);
  });
});
