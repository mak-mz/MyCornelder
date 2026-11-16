import "server-only";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { visiblePostWhere } from "./access";
import { PulseError, RATE_LIMITS } from "./constants";

/**
 * Server-side checks shared by every Pulse write. They play the role the
 * spec gives to RLS: nothing is written unless these pass.
 */

export function requirePulsePermission(principal: Principal, key: PermissionKey): void {
  if (!can(principal, key)) throw new ForbiddenError(key);
}

type RateLimitKind = keyof typeof RATE_LIMITS;

/** Counts recent rows in the database, so the limit holds on every instance. */
export async function assertWithinRateLimit(
  kind: RateLimitKind,
  userId: string,
): Promise<void> {
  const { max, windowMs } = RATE_LIMITS[kind];
  const since = new Date(Date.now() - windowMs);
  const recent =
    kind === "posts"
      ? await db.pulsePost.count({
          where: { authorId: userId, createdAt: { gte: since } },
        })
      : kind === "comments"
        ? await db.pulseComment.count({
            where: { authorId: userId, createdAt: { gte: since } },
          })
        : await db.pulseReport.count({
            where: { reporterId: userId, createdAt: { gte: since } },
          });
  if (recent >= max) throw new PulseError("rate_limited");
}

export interface VisiblePost {
  id: string;
  authorId: string;
  groupId: string | null;
  kind: "POST" | "ANNOUNCEMENT" | "QUESTION" | "RECOGNITION";
  body: string;
}

/** The post, only if the viewer may see it; otherwise "not_found" (no leak). */
export async function findVisiblePost(
  principal: Principal,
  postId: string,
): Promise<VisiblePost> {
  const post = await db.pulsePost.findFirst({
    where: { id: postId, ...visiblePostWhere(principal) },
    select: { id: true, authorId: true, groupId: true, kind: true, body: true },
  });
  if (!post) throw new PulseError("not_found");
  return post;
}

export type GroupRole = "ADMIN" | "MEMBER" | null;

/** The viewer's active role in a group (null when not an active member). */
export async function activeGroupRole(
  groupId: string,
  userId: string,
): Promise<GroupRole> {
  const membership = await db.pulseGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, status: true },
  });
  return membership?.status === "ACTIVE" ? membership.role : null;
}

/** Posting into a community requires active membership (or managing groups). */
export async function assertCanPostInGroup(
  principal: Principal,
  groupId: string,
): Promise<GroupRole> {
  const group = await db.pulseGroup.findFirst({
    where: { id: groupId, archivedAt: null },
    select: { id: true },
  });
  if (!group) throw new PulseError("not_found");
  const role = await activeGroupRole(groupId, principal.userId);
  if (role) return role;
  if (can(principal, "pulse:groups_manage")) return "ADMIN";
  throw new PulseError("not_member");
}

/** Moderators everywhere, group administrators inside their group. */
export async function canModeratePost(
  principal: Principal,
  post: Pick<VisiblePost, "groupId">,
): Promise<boolean> {
  if (can(principal, "pulse:moderate")) return true;
  if (!post.groupId) return false;
  return (await activeGroupRole(post.groupId, principal.userId)) === "ADMIN";
}

/**
 * Keeps only mentions of active colleagues who can see the content: in a
 * private community, non-members are dropped so a mention never leaks it.
 */
export async function filterMentionTargets(
  ids: readonly string[],
  groupId: string | null,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const group = groupId
    ? await db.pulseGroup.findUnique({
        where: { id: groupId },
        select: { visibility: true },
      })
    : null;
  const users = await db.user.findMany({
    where: {
      id: { in: [...ids] },
      status: "ACTIVE",
      deletedAt: null,
      ...(group?.visibility === "PRIVATE" && groupId
        ? { pulseMemberships: { some: { groupId, status: "ACTIVE" } } }
        : {}),
    },
    select: { id: true },
  });
  const allowed = new Set(users.map((user) => user.id));
  return ids.filter((id) => allowed.has(id));
}

/** Display names for notifications and mention rendering. */
export async function displayNames(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const profiles = await db.employeeProfile.findMany({
    where: { userId: { in: [...ids] } },
    select: { userId: true, displayName: true },
  });
  return new Map(profiles.map((profile) => [profile.userId, profile.displayName]));
}
