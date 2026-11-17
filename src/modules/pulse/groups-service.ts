import "server-only";
import { getTranslations } from "next-intl/server";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { uniqueSlug } from "@/lib/slug";
import { type Principal, can } from "@/modules/authorization/policy";
import { notifyUsers } from "@/modules/notifications/service";
import { PulseError } from "./constants";
import { requirePulsePermission } from "./guards";
import { type GroupAbilities, groupAbilities, removesLastAdmin } from "./groups-rules";
import type { GroupInput, InviteInput, MemberRoleInput } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

/**
 * Community management. Every function re-reads the group and the actor's
 * membership and checks `groupAbilities` itself, so nothing depends on which
 * buttons the page happened to show.
 */

interface GroupContext {
  id: string;
  slug: string;
  name: string;
  abilities: GroupAbilities;
}

async function loadGroup(principal: Principal, groupId: string): Promise<GroupContext> {
  const group = await db.pulseGroup.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      slug: true,
      name: true,
      visibility: true,
      archivedAt: true,
      members: {
        where: { userId: principal.userId },
        select: { role: true, status: true },
        take: 1,
      },
    },
  });
  if (!group) throw new PulseError("not_found");
  const abilities = groupAbilities({
    visibility: group.visibility,
    archived: group.archivedAt !== null,
    membership: group.members[0] ?? null,
    managesAllGroups: can(principal, "pulse:groups_manage"),
    mayPost: can(principal, "pulse:post"),
  });
  // Someone who cannot even see it gets the same answer as a missing group.
  if (!abilities.canView && !abilities.canManage) throw new PulseError("not_found");
  return { id: group.id, slug: group.slug, name: group.name, abilities };
}

function requireManage(group: GroupContext): void {
  if (!group.abilities.canManage) throw new PulseError("forbidden");
}

/** The cover must be the actor's own image upload. */
async function verifyCover(userId: string, coverId: string | null): Promise<void> {
  if (!coverId) return;
  const asset = await db.mediaAsset.findFirst({
    where: { id: coverId, uploadedById: userId, kind: "image" },
    select: { id: true },
  });
  if (!asset) throw new PulseError("invalid_media");
}

async function activeAdminCount(groupId: string): Promise<number> {
  return db.pulseGroupMember.count({
    where: { groupId, status: "ACTIVE", role: "ADMIN" },
  });
}

async function notifyInvited(
  userIds: string[],
  group: { slug: string; name: string },
  actorId: string,
): Promise<void> {
  const t = await getTranslations({ locale: "pt", namespace: "pulse.notify" });
  await notifyUsers(
    userIds,
    {
      type: "PULSE_GROUP",
      title: t("groupInvite", { group: group.name }),
      href: `/pulse/communities/${group.slug}`,
    },
    actorId,
  );
}

export async function createGroup(
  principal: Principal,
  input: GroupInput,
): Promise<{ slug: string }> {
  requirePulsePermission(principal, "pulse:groups_create");
  await verifyCover(principal.userId, input.coverId);
  const taken = await db.pulseGroup.findMany({
    where: { slug: { startsWith: uniqueSlug(input.name, new Set()) } },
    select: { slug: true },
  });
  const slug = uniqueSlug(input.name, new Set(taken.map((row) => row.slug)));
  const group = await db.pulseGroup.create({
    data: {
      slug,
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      coverId: input.coverId,
      createdById: principal.userId,
      members: {
        create: {
          userId: principal.userId,
          role: "ADMIN",
          status: "ACTIVE",
          joinedAt: new Date(),
        },
      },
    },
    select: { id: true, slug: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.create",
    entityType: "PulseGroup",
    entityId: group.id,
    metadata: { visibility: input.visibility },
  });
  translateAfterSave("pulseGroup", group.id);
  return { slug: group.slug };
}

export async function updateGroup(
  principal: Principal,
  groupId: string,
  input: GroupInput,
): Promise<void> {
  const group = await loadGroup(principal, groupId);
  requireManage(group);
  await verifyCover(principal.userId, input.coverId);
  await db.pulseGroup.update({
    where: { id: group.id },
    data: {
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      coverId: input.coverId,
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.update",
    entityType: "PulseGroup",
    entityId: group.id,
    metadata: { visibility: input.visibility },
  });
  translateAfterSave("pulseGroup", group.id);
}

export async function archiveGroup(principal: Principal, groupId: string): Promise<void> {
  const group = await loadGroup(principal, groupId);
  requireManage(group);
  await db.pulseGroup.update({
    where: { id: group.id },
    data: { archivedAt: new Date() },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.archive",
    entityType: "PulseGroup",
    entityId: group.id,
  });
}

/** Brings an archived community back (pulse:groups_manage). */
export async function restoreGroup(principal: Principal, groupId: string): Promise<void> {
  requirePulsePermission(principal, "pulse:groups_manage");
  const result = await db.pulseGroup.updateMany({
    where: { id: groupId, archivedAt: { not: null } },
    data: { archivedAt: null },
  });
  if (result.count === 0) throw new PulseError("not_found");
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.restore",
    entityType: "PulseGroup",
    entityId: groupId,
  });
}

/** Joins a public community, or accepts an invitation to any community. */
export async function joinGroup(principal: Principal, groupId: string): Promise<void> {
  requirePulsePermission(principal, "pulse:view");
  const group = await loadGroup(principal, groupId);
  const { canJoin, canRespondToInvite } = group.abilities;
  if (!canJoin && !canRespondToInvite) throw new PulseError("forbidden");
  await db.pulseGroupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: principal.userId } },
    update: { status: "ACTIVE", joinedAt: new Date() },
    create: {
      groupId: group.id,
      userId: principal.userId,
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: canRespondToInvite ? "pulse.group.invite_accept" : "pulse.group.join",
    entityType: "PulseGroup",
    entityId: group.id,
  });
}

/** Leaves a community or declines an invitation. The last admin must stay. */
export async function leaveGroup(principal: Principal, groupId: string): Promise<void> {
  const group = await loadGroup(principal, groupId);
  const membership = await db.pulseGroupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId: principal.userId } },
    select: { role: true, status: true },
  });
  if (!membership) return;
  if (removesLastAdmin(await activeAdminCount(group.id), membership)) {
    throw new PulseError("last_admin");
  }
  await db.pulseGroupMember.delete({
    where: { groupId_userId: { groupId: group.id, userId: principal.userId } },
  });
  await writeAudit({
    actorId: principal.userId,
    action:
      membership.status === "INVITED"
        ? "pulse.group.invite_decline"
        : "pulse.group.leave",
    entityType: "PulseGroup",
    entityId: group.id,
  });
}

/** Invites active colleagues who are not members yet; returns how many. */
export async function inviteMembers(
  principal: Principal,
  input: InviteInput,
): Promise<number> {
  const group = await loadGroup(principal, input.groupId);
  requireManage(group);
  const candidates = await db.user.findMany({
    where: {
      id: { in: input.userIds, not: principal.userId },
      status: "ACTIVE",
      deletedAt: null,
      pulseMemberships: { none: { groupId: group.id } },
    },
    select: { id: true },
  });
  const ids = candidates.map((user) => user.id);
  if (ids.length === 0) return 0;
  await db.pulseGroupMember.createMany({
    data: ids.map((userId) => ({
      groupId: group.id,
      userId,
      status: "INVITED" as const,
      invitedById: principal.userId,
    })),
    skipDuplicates: true,
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.invite",
    entityType: "PulseGroup",
    entityId: group.id,
    metadata: { invited: ids.length },
  });
  await notifyInvited(ids, group, principal.userId);
  return ids.length;
}

export async function setMemberRole(
  principal: Principal,
  input: MemberRoleInput,
): Promise<void> {
  const group = await loadGroup(principal, input.groupId);
  requireManage(group);
  const target = await db.pulseGroupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId: input.userId } },
    select: { role: true, status: true },
  });
  if (!target || target.status !== "ACTIVE") throw new PulseError("not_found");
  if (
    input.role === "MEMBER" &&
    removesLastAdmin(await activeAdminCount(group.id), target)
  ) {
    throw new PulseError("last_admin");
  }
  await db.pulseGroupMember.update({
    where: { groupId_userId: { groupId: group.id, userId: input.userId } },
    data: { role: input.role },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.role",
    entityType: "PulseGroup",
    entityId: group.id,
    metadata: { targetUserId: input.userId, role: input.role },
  });
}

/** Removes a member or withdraws an invitation. */
export async function removeMember(
  principal: Principal,
  groupId: string,
  userId: string,
): Promise<void> {
  const group = await loadGroup(principal, groupId);
  requireManage(group);
  if (userId === principal.userId) throw new PulseError("forbidden");
  const target = await db.pulseGroupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId } },
    select: { role: true, status: true },
  });
  if (!target) return;
  if (removesLastAdmin(await activeAdminCount(group.id), target)) {
    throw new PulseError("last_admin");
  }
  await db.pulseGroupMember.delete({
    where: { groupId_userId: { groupId: group.id, userId } },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.group.remove_member",
    entityType: "PulseGroup",
    entityId: group.id,
    metadata: { targetUserId: userId },
  });
}
