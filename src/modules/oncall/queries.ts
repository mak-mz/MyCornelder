import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { maputoToday } from "@/modules/dashboard/queries";
import type { EmergencyContact } from "./contacts";
import { storedContactsSchema } from "./schemas";
import { type RosterHighlights, isFresh, rosterHighlights } from "./week";

export const EMERGENCY_CONTACTS_KEY = "emergency.contacts";
/** Tables kept in view: enough for this week, next week and a short history. */
const RECENT_ROSTERS = 12;

export interface RosterView {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  notes: string | null;
  createdAt: Date;
  /** "image" or "pdf". */
  kind: string;
  mediaId: string;
  url: string;
  isFresh: boolean;
}

const select = {
  id: true,
  weekStart: true,
  weekEnd: true,
  notes: true,
  createdAt: true,
  mediaId: true,
  media: { select: { kind: true } },
} as const;

type Row = {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  notes: string | null;
  createdAt: Date;
  mediaId: string;
  media: { kind: string };
};

function toView(row: Row, now: Date): RosterView {
  return {
    id: row.id,
    weekStart: row.weekStart,
    weekEnd: row.weekEnd,
    notes: row.notes,
    createdAt: row.createdAt,
    kind: row.media.kind,
    mediaId: row.mediaId,
    url: mediaUrl(row.mediaId),
    isFresh: isFresh(row.createdAt, now),
  };
}

/** Most recent tables first (by the week they cover). */
export async function listRosters(
  now = new Date(),
  take = RECENT_ROSTERS,
): Promise<RosterView[]> {
  const rows = await db.onCallRoster.findMany({
    select,
    orderBy: [{ weekStart: "desc" }, { createdAt: "desc" }],
    take,
  });
  return rows.map((row) => toView(row, now));
}

/** This week's table and, once sent, next week's. */
export async function getRosterHighlights(
  now = new Date(),
): Promise<RosterHighlights<RosterView>> {
  return rosterHighlights(await listRosters(now), maputoToday(now));
}

export async function getRoster(
  id: string,
  now = new Date(),
): Promise<RosterView | null> {
  const row = await db.onCallRoster.findUnique({ where: { id }, select });
  return row ? toView(row, now) : null;
}

export async function getEmergencyContacts(): Promise<EmergencyContact[]> {
  const row = await db.setting.findUnique({ where: { key: EMERGENCY_CONTACTS_KEY } });
  const parsed = storedContactsSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : [];
}
