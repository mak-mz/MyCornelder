import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { profilePhotoUrl } from "@/lib/photos";
import { type Principal, can } from "@/modules/authorization/policy";
import {
  type GroupAbilities,
  type GroupMembership,
  groupAbilities,
} from "./groups-rules";

/** Read side of a community page; abilities come from the pure rules. */

export interface GroupPage {
  id: string;
  slug: string;
  name: string;
  description: string;
  visibility: "PUBLIC" | "PRIVATE";
  coverId: string | null;
  coverUrl: string | null;
  memberCount: number;
  membership: GroupMembership | null;
  abilities: GroupAbilities;
}

/** The community, or null when the viewer may not see it (same as missing). */
export async function getGroupPage(
  principal: Principal,
  slug: string,
): Promise<GroupPage | null> {
  const group = await db.pulseGroup.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      visibility: true,
      coverId: true,
      archivedAt: true,
      _count: { select: { members: { where: { status: "ACTIVE" } } } },
      members: {
        where: { userId: principal.userId },
        select: { role: true, status: true },
        take: 1,
      },
    },
  });
  if (!group) return null;
  const membership = group.members[0] ?? null;
  const abilities = groupAbilities({
    visibility: group.visibility,
    archived: group.archivedAt !== null,
    membership,
    managesAllGroups: can(principal, "pulse:groups_manage"),
    mayPost: can(principal, "pulse:post"),
  });
  if (!abilities.canView) return null;
  return {
    id: group.id,
    slug: group.slug,
    name: group.name,
    description: group.description,
    visibility: group.visibility,
    coverId: group.coverId,
    coverUrl: group.coverId ? mediaUrl(group.coverId) : null,
    memberCount: group._count.members,
    membership,
    abilities,
  };
}

export interface GroupMemberView {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  department: string | null;
  photoUrl: string | null;
  role: "ADMIN" | "MEMBER";
  status: "ACTIVE" | "INVITED" | "REQUESTED";
}

/** Members (administrators first); invitations only for those who manage. */
export async function listGroupMembers(
  groupId: string,
  includeInvitations: boolean,
): Promise<GroupMemberView[]> {
  const rows = await db.pulseGroupMember.findMany({
    where: {
      groupId,
      status: includeInvitations ? { in: ["ACTIVE", "INVITED"] } : "ACTIVE",
      user: { status: "ACTIVE", deletedAt: null },
    },
    select: {
      role: true,
      status: true,
      user: {
        select: {
          id: true,
          profile: {
            select: {
              displayName: true,
              jobTitle: true,
              photoKey: true,
              department: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  return rows
    .map((row) => ({
      userId: row.user.id,
      displayName: row.user.profile?.displayName ?? "—",
      jobTitle: row.user.profile?.jobTitle ?? null,
      department: row.user.profile?.department?.name ?? null,
      photoUrl: profilePhotoUrl(row.user.id, row.user.profile?.photoKey),
      role: row.role,
      status: row.status,
    }))
    .sort(
      (a, b) =>
        Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE") ||
        Number(b.role === "ADMIN") - Number(a.role === "ADMIN") ||
        a.displayName.localeCompare(b.displayName, "pt"),
    );
}

export interface AdminGroupRow {
  id: string;
  name: string;
  slug: string;
  visibility: "PUBLIC" | "PRIVATE";
  archivedAt: Date | null;
  createdAt: Date;
  department: string | null;
  members: number;
  posts: number;
  admins: string[];
}

/**
 * Every community, archived ones included, for the administration
 * (pulse:groups_manage, checked by the page). Names only, never posts.
 */
export async function listGroupsForAdmin(): Promise<AdminGroupRow[]> {
  const groups = await db.pulseGroup.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      visibility: true,
      archivedAt: true,
      createdAt: true,
      department: { select: { name: true } },
      members: {
        where: { status: "ACTIVE", role: "ADMIN" },
        select: { user: { select: { profile: { select: { displayName: true } } } } },
      },
      _count: {
        select: {
          members: { where: { status: "ACTIVE" } },
          posts: { where: { deletedAt: null } },
        },
      },
    },
    orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { name: "asc" }],
  });
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    slug: group.slug,
    visibility: group.visibility,
    archivedAt: group.archivedAt,
    createdAt: group.createdAt,
    department: group.department?.name ?? null,
    members: group._count.members,
    posts: group._count.posts,
    admins: group.members.map((m) => m.user.profile?.displayName ?? "—"),
  }));
}
