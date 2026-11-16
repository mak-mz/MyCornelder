import { describe, expect, it } from "vitest";
import { groupAbilities, removesLastAdmin } from "./groups-rules";

const base = {
  visibility: "PUBLIC" as const,
  archived: false,
  membership: null,
  managesAllGroups: false,
  mayPost: true,
};
const ACTIVE_MEMBER = { role: "MEMBER" as const, status: "ACTIVE" as const };
const ACTIVE_ADMIN = { role: "ADMIN" as const, status: "ACTIVE" as const };

describe("groupAbilities", () => {
  it("lets anyone read and join a public community, but post only after joining", () => {
    expect(groupAbilities(base)).toMatchObject({
      canView: true,
      canRead: true,
      canPost: false,
      canJoin: true,
      canLeave: false,
      canManage: false,
    });
  });

  it("lets an active member post and leave", () => {
    expect(groupAbilities({ ...base, membership: ACTIVE_MEMBER })).toMatchObject({
      canPost: true,
      canJoin: false,
      canLeave: true,
      canManage: false,
    });
  });

  it("hides a private community from outsiders entirely", () => {
    expect(groupAbilities({ ...base, visibility: "PRIVATE" })).toMatchObject({
      canView: false,
      canRead: false,
      canJoin: false,
    });
  });

  it("shows a private community to someone invited, but not its posts", () => {
    const invited = {
      ...base,
      visibility: "PRIVATE" as const,
      membership: { role: "MEMBER" as const, status: "INVITED" as const },
    };
    expect(groupAbilities(invited)).toMatchObject({
      canView: true,
      canRead: false,
      canPost: false,
      canJoin: false,
      canRespondToInvite: true,
    });
  });

  it("gives group administrators and community managers management", () => {
    expect(groupAbilities({ ...base, membership: ACTIVE_ADMIN }).canManage).toBe(true);
    const manager = { ...base, visibility: "PRIVATE" as const, managesAllGroups: true };
    expect(groupAbilities(manager)).toMatchObject({
      canRead: true,
      canManage: true,
      canPost: true,
    });
  });

  it("does not let an employee without pulse:post publish even as a member", () => {
    expect(
      groupAbilities({ ...base, mayPost: false, membership: ACTIVE_MEMBER }).canPost,
    ).toBe(false);
  });

  it("freezes an archived community", () => {
    expect(
      groupAbilities({ ...base, archived: true, membership: ACTIVE_ADMIN }),
    ).toMatchObject({ canView: false, canPost: false, canJoin: false, canManage: false });
  });
});

describe("removesLastAdmin", () => {
  it("protects the only administrator", () => {
    expect(removesLastAdmin(1, ACTIVE_ADMIN)).toBe(true);
    expect(removesLastAdmin(2, ACTIVE_ADMIN)).toBe(false);
    expect(removesLastAdmin(1, ACTIVE_MEMBER)).toBe(false);
    expect(removesLastAdmin(1, null)).toBe(false);
  });
});
