import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { type PhotoInput, processProfilePhoto } from "./image";

/** Employees manage their own photo; HR and administrators manage anyone's. */
export function canManagePhoto(actor: Principal, targetUserId: string): boolean {
  if (can(actor, "employees:manage")) return true;
  return actor.userId === targetUserId && can(actor, "profile:update_own");
}

function assertCanManagePhoto(actor: Principal, targetUserId: string): void {
  if (!canManagePhoto(actor, targetUserId)) throw new ForbiddenError("employees:manage");
}

function newPhotoKey(): string {
  return Date.now().toString(36);
}

/** Stores a new photo and returns its version key. */
export async function saveProfilePhoto(
  actor: Principal,
  targetUserId: string,
  input: PhotoInput,
): Promise<string> {
  assertCanManagePhoto(actor, targetUserId);
  const { data, mimeType } = await processProfilePhoto(input);
  const photoKey = newPhotoKey();
  const bytes = new Uint8Array(data);

  await db.$transaction([
    db.profilePhoto.upsert({
      where: { userId: targetUserId },
      create: { userId: targetUserId, data: bytes, mimeType },
      update: { data: bytes, mimeType },
    }),
    db.employeeProfile.update({ where: { userId: targetUserId }, data: { photoKey } }),
  ]);
  await writeAudit({
    actorId: actor.userId,
    action: "profile.photo.update",
    entityType: "user",
    entityId: targetUserId,
  });
  return photoKey;
}

export async function removeProfilePhoto(
  actor: Principal,
  targetUserId: string,
): Promise<void> {
  assertCanManagePhoto(actor, targetUserId);
  await db.$transaction([
    db.profilePhoto.deleteMany({ where: { userId: targetUserId } }),
    db.employeeProfile.update({
      where: { userId: targetUserId },
      data: { photoKey: null },
    }),
  ]);
  await writeAudit({
    actorId: actor.userId,
    action: "profile.photo.remove",
    entityType: "user",
    entityId: targetUserId,
  });
}

export interface StoredPhoto {
  data: Uint8Array;
  mimeType: string;
}

export async function getProfilePhoto(userId: string): Promise<StoredPhoto | null> {
  return db.profilePhoto.findUnique({
    where: { userId },
    select: { data: true, mimeType: true },
  });
}
