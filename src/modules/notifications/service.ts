import "server-only";
import type { NotificationType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { AudienceSelection } from "@/modules/news/audience";

export interface NotificationPayload {
  type: NotificationType;
  title: string;
  body?: string;
  href?: string;
}

/** Users who opted out of in-app notifications for this type. */
async function optedOutUserIds(
  userIds: string[],
  type: NotificationType,
): Promise<Set<string>> {
  const rows = await db.notificationPreference.findMany({
    where: { userId: { in: userIds }, type, inApp: false },
    select: { userId: true },
  });
  return new Set(rows.map((row) => row.userId));
}

/**
 * Creates an in-app notification for each user, skipping opted-out users and
 * the actor (people are not notified about their own actions).
 */
export async function notifyUsers(
  userIds: readonly string[],
  payload: NotificationPayload,
  actorId?: string | null,
): Promise<number> {
  const unique = [...new Set(userIds)].filter((id) => id !== actorId);
  if (unique.length === 0) return 0;
  try {
    const optedOut = await optedOutUserIds(unique, payload.type);
    const recipients = unique.filter((id) => !optedOut.has(id));
    if (recipients.length === 0) return 0;
    const result = await db.notification.createMany({
      data: recipients.map((userId) => ({ userId, ...payload })),
    });
    return result.count;
  } catch (error: unknown) {
    logger.error("notifications.create_failed", error, { type: payload.type });
    return 0;
  }
}

/** Resolves the active users matched by an audience selection ("all" = everyone). */
export async function resolveAudienceUserIds(
  selection: AudienceSelection,
): Promise<string[]> {
  const base = { status: "ACTIVE" as const, deletedAt: null };
  const where =
    selection.mode === "department"
      ? { ...base, profile: { departmentId: { in: selection.departmentIds } } }
      : selection.mode === "location"
        ? { ...base, profile: { locationId: { in: selection.locationIds } } }
        : selection.mode === "role"
          ? { ...base, roles: { some: { role: { key: { in: selection.roleKeys } } } } }
          : base;
  const users = await db.user.findMany({ where, select: { id: true } });
  return users.map((user) => user.id);
}

export async function notifyAudience(
  selection: AudienceSelection,
  payload: NotificationPayload,
  actorId?: string | null,
): Promise<number> {
  const userIds = await resolveAudienceUserIds(selection);
  return notifyUsers(userIds, payload, actorId);
}

/** Users holding a permission (e.g. reviewers), for routing work notifications. */
export async function userIdsWithPermission(permissionKey: string): Promise<string[]> {
  const users = await db.user.findMany({
    where: {
      status: "ACTIVE",
      deletedAt: null,
      roles: {
        some: { role: { permissions: { some: { permission: { key: permissionKey } } } } },
      },
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}
