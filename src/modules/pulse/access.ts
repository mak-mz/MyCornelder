import type { Prisma } from "@/generated/prisma/client";
import { type Principal, can } from "@/modules/authorization/policy";

/**
 * CdM Pulse visibility rules. The database is only reached through Prisma on
 * the server, so these `where` builders are the equivalent of RLS policies:
 * every Pulse query that returns groups or posts must go through them.
 *
 * Private communities are invite-only. Someone invited may see the
 * community's name and description (to accept), never its posts.
 */

/** Groups whose posts the viewer may read: public, or private and a member. */
export function readableGroupWhere(principal: Principal): Prisma.PulseGroupWhereInput {
  if (can(principal, "pulse:groups_manage")) return { archivedAt: null };
  return {
    archivedAt: null,
    OR: [
      { visibility: "PUBLIC" },
      { members: { some: { userId: principal.userId, status: "ACTIVE" } } },
    ],
  };
}

/** Groups the viewer may see listed: readable ones plus private invitations. */
export function visibleGroupWhere(principal: Principal): Prisma.PulseGroupWhereInput {
  if (can(principal, "pulse:groups_manage")) return { archivedAt: null };
  return {
    archivedAt: null,
    OR: [
      { visibility: "PUBLIC" },
      {
        members: {
          some: { userId: principal.userId, status: { in: ["ACTIVE", "INVITED"] } },
        },
      },
    ],
  };
}

/**
 * Posts the viewer may see: company-wide posts, posts in public groups and
 * posts in private groups they belong to. Deleted and hidden posts are
 * excluded (moderators review hidden posts from the moderation queue).
 */
export function visiblePostWhere(principal: Principal): Prisma.PulsePostWhereInput {
  return {
    deletedAt: null,
    hiddenAt: null,
    OR: [{ groupId: null }, { group: readableGroupWhere(principal) }],
  };
}
