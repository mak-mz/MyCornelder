import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import {
  canViewIdea,
  ideaReference,
  isPublicIdeaStatus,
  visibleIdeaWhere,
} from "./access";

const employee = buildPrincipal({
  userId: "u1",
  departmentId: null,
  locationId: null,
  roles: [{ key: "employee", departmentId: null, permissions: ["ideas:submit"] }],
});

const reviewer = buildPrincipal({
  userId: "u2",
  departmentId: null,
  locationId: null,
  roles: [
    { key: "hr_team", departmentId: null, permissions: ["ideas:submit", "ideas:review"] },
  ],
});

describe("canViewIdea", () => {
  it("shows an employee their own idea whatever its status", () => {
    expect(canViewIdea(employee, { status: "SUBMITTED", authorId: "u1" })).toBe(true);
    expect(canViewIdea(employee, { status: "NOT_APPROVED", authorId: "u1" })).toBe(true);
  });

  it("hides a colleague's idea until it is approved", () => {
    expect(canViewIdea(employee, { status: "SUBMITTED", authorId: "u9" })).toBe(false);
    expect(canViewIdea(employee, { status: "UNDER_REVIEW", authorId: "u9" })).toBe(false);
    expect(canViewIdea(employee, { status: "NOT_APPROVED", authorId: "u9" })).toBe(false);
    expect(canViewIdea(employee, { status: "APPROVED", authorId: "u9" })).toBe(true);
    expect(canViewIdea(employee, { status: "COMPLETED", authorId: "u9" })).toBe(true);
  });

  it("never links an anonymous idea to anyone, so only public ones are visible", () => {
    expect(canViewIdea(employee, { status: "SUBMITTED", authorId: null })).toBe(false);
    expect(canViewIdea(employee, { status: "IN_PROGRESS", authorId: null })).toBe(true);
  });

  it("lets reviewers see every idea", () => {
    expect(canViewIdea(reviewer, { status: "SUBMITTED", authorId: null })).toBe(true);
    expect(canViewIdea(reviewer, { status: "NOT_APPROVED", authorId: "u9" })).toBe(true);
  });
});

describe("visibleIdeaWhere", () => {
  it("limits employees to their own ideas and the public outcomes", () => {
    expect(visibleIdeaWhere(employee)).toEqual({
      OR: [
        { authorId: "u1" },
        { status: { in: ["APPROVED", "IN_PROGRESS", "COMPLETED"] } },
      ],
    });
  });

  it("does not restrict reviewers", () => {
    expect(visibleIdeaWhere(reviewer)).toEqual({});
  });
});

describe("ideaReference", () => {
  it("pads the yearly sequence to five digits", () => {
    expect(ideaReference(2026, 42)).toBe("ID-2026-00042");
    expect(ideaReference(2027, 1)).toBe("ID-2027-00001");
  });
});

describe("isPublicIdeaStatus", () => {
  it("treats only approved, in-progress and completed ideas as public", () => {
    expect(isPublicIdeaStatus("APPROVED")).toBe(true);
    expect(isPublicIdeaStatus("SUBMITTED")).toBe(false);
    expect(isPublicIdeaStatus("NOT_APPROVED")).toBe(false);
  });
});
