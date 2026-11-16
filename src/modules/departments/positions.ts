import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { profilePhotoUrl } from "@/lib/photos";
import { type ChartPerson, ORG_POSITIONS, type OrgPosition } from "./organogram";
import {
  type PositionHolderIds,
  parseChartNote,
  parsePositionHolders,
} from "./position-holders";

/** Setting that records who holds each org chart position. */
const SETTING_KEY = "orgChart.positions";
/** Setting with the note shown under the org chart. */
const NOTE_KEY = "orgChart.note";

/** The admin's note under the chart; null when none was ever saved. */
export async function getChartNote(): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key: NOTE_KEY } });
  return parseChartNote(row?.value);
}

export async function saveChartNote(actorId: string, text: string): Promise<void> {
  await db.setting.upsert({
    where: { key: NOTE_KEY },
    update: { value: { text }, updatedById: actorId },
    create: { key: NOTE_KEY, value: { text }, updatedById: actorId },
  });
  await writeAudit({
    actorId,
    action: "orgChart.note.update",
    entityType: "Setting",
    entityId: NOTE_KEY,
    metadata: { length: text.length },
  });
}

export async function getPositionHolderIds(): Promise<PositionHolderIds> {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY } });
  return parsePositionHolders(row?.value);
}

/**
 * The people holding the positions, with their current photo. A holder who
 * has left (inactive or deleted) shows as "to be defined".
 */
export async function getPositionHolders(): Promise<
  Record<OrgPosition, ChartPerson | null>
> {
  const ids = await getPositionHolderIds();
  const userIds = ORG_POSITIONS.map((position) => ids[position]).filter(
    (id): id is string => id !== null,
  );
  const profiles =
    userIds.length === 0
      ? []
      : await db.employeeProfile.findMany({
          where: { userId: { in: userIds }, user: { status: "ACTIVE", deletedAt: null } },
          select: {
            userId: true,
            displayName: true,
            photoKey: true,
            jobTitle: true,
            phoneExt: true,
            user: { select: { email: true } },
          },
        });
  const byId = new Map(
    profiles.map((profile) => [
      profile.userId,
      {
        userId: profile.userId,
        name: profile.displayName,
        photoUrl: profilePhotoUrl(profile.userId, profile.photoKey),
        jobTitle: profile.jobTitle,
        phoneExt: profile.phoneExt,
        email: profile.user.email,
      },
    ]),
  );
  return Object.fromEntries(
    ORG_POSITIONS.map((position) => {
      const id = ids[position];
      return [position, id ? (byId.get(id) ?? null) : null];
    }),
  ) as Record<OrgPosition, ChartPerson | null>;
}

export async function savePositionHolders(
  actorId: string,
  holders: PositionHolderIds,
): Promise<void> {
  await db.setting.upsert({
    where: { key: SETTING_KEY },
    update: { value: holders, updatedById: actorId },
    create: { key: SETTING_KEY, value: holders, updatedById: actorId },
  });
  await writeAudit({
    actorId,
    action: "orgChart.positions.update",
    entityType: "Setting",
    entityId: SETTING_KEY,
    metadata: holders,
  });
}
