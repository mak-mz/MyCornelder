import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { maputoToday } from "@/modules/dashboard/queries";
import { type RosterHighlights, isFresh, rosterHighlights } from "@/modules/oncall/week";
import { type WeeklyMenu, parseStoredMenu } from "./menu";

/** Menus kept in view: this week, next week and a short history. */
const RECENT_MENUS = 12;

export interface MenuView {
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
  /** The dishes per day; null until read from the file or typed in. */
  menu: WeeklyMenu | null;
}

const select = {
  id: true,
  weekStart: true,
  weekEnd: true,
  notes: true,
  menu: true,
  createdAt: true,
  mediaId: true,
  media: { select: { kind: true } },
} as const;

interface Row {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  notes: string | null;
  menu: unknown;
  createdAt: Date;
  mediaId: string;
  media: { kind: string };
}

function toView(row: Row, now: Date): MenuView {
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
    menu: parseStoredMenu(row.menu),
  };
}

/** Most recent menus first (by the week they cover). */
export async function listMenus(now = new Date()): Promise<MenuView[]> {
  const rows = await db.mealMenu.findMany({
    select,
    orderBy: [{ weekStart: "desc" }, { createdAt: "desc" }],
    take: RECENT_MENUS,
  });
  return rows.map((row) => toView(row, now));
}

/** This week's menu and, once published, next week's. */
export async function getMenuHighlights(
  now = new Date(),
): Promise<RosterHighlights<MenuView>> {
  return rosterHighlights(await listMenus(now), maputoToday(now));
}

export async function getMenu(id: string, now = new Date()): Promise<MenuView | null> {
  const row = await db.mealMenu.findUnique({ where: { id }, select });
  return row ? toView(row, now) : null;
}
