import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { maputoToday } from "@/modules/dashboard/queries";
import type { EmergencyContact } from "./contacts";
import type { RosterTable } from "./pdf-table";
import { storedContactsSchema, storedTableSchema } from "./schemas";
import { type RosterHighlights, isFresh, rosterHighlights } from "./week";
import { localize } from "@/modules/translations/service";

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
  /** Read from the PDF when it was uploaded; null for images or unreadable files. */
  table: RosterTable | null;
}

const select = {
  id: true,
  weekStart: true,
  weekEnd: true,
  notes: true,
  table: true,
  createdAt: true,
  mediaId: true,
  media: { select: { kind: true } },
} as const;

type Row = {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  notes: string | null;
  table: unknown;
  createdAt: Date;
  mediaId: string;
  media: { kind: string };
};

function parseStoredTable(value: unknown): RosterTable | null {
  if (value === null || value === undefined) return null;
  const parsed = storedTableSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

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
    table: parseStoredTable(row.table),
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
  return rosterHighlights(
    await localize("onCallRoster", await listRosters(now)),
    maputoToday(now),
  );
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
