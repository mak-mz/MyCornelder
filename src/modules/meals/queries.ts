import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { maputoToday } from "@/modules/dashboard/queries";
import { type RosterHighlights, isFresh, rosterHighlights } from "@/modules/oncall/week";
import { type MealChoiceCourse, isChoiceCourse } from "./choice";
import { type MenuDay, type WeeklyMenu, dayFor, parseStoredMenu } from "./menu";
import { getLocale } from "next-intl/server";
import { TARGET_LOCALE, englishFieldsFor } from "@/modules/translations/service";
import { translateMenu } from "./translation";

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

/**
 * This week's menu and, once published, next week's, in the reader's language
 * (the dishes in English where a translation exists).
 */
export async function getMenuHighlights(
  now = new Date(),
): Promise<RosterHighlights<MenuView>> {
  return rosterHighlights(await inReaderLanguage(await listMenus(now)), maputoToday(now));
}

async function inReaderLanguage(menus: MenuView[]): Promise<MenuView[]> {
  if (menus.length === 0 || (await getLocale()) !== TARGET_LOCALE) return menus;
  const english = await englishFieldsFor(
    "mealMenu",
    menus.map((menu) => menu.id),
  );
  return menus.map((menu) => {
    const fields = english.get(menu.id);
    if (!fields) return menu;
    return {
      ...menu,
      notes: fields.notes?.trim() ? fields.notes : menu.notes,
      menu: menu.menu ? translateMenu(menu.menu, fields) : null,
    };
  });
}

export async function getMenu(id: string, now = new Date()): Promise<MenuView | null> {
  const row = await db.mealMenu.findUnique({ where: { id }, select });
  return row ? toView(row, now) : null;
}

/** The viewer's picks for the given dates, as `YYYY-MM-DD` → course. */
export async function getMyChoices(
  userId: string,
  dates: readonly string[],
): Promise<Map<string, MealChoiceCourse>> {
  if (dates.length === 0) return new Map();
  const rows = await db.mealChoice.findMany({
    where: { userId, date: { in: dates.map((date) => new Date(`${date}T00:00:00Z`)) } },
    select: { date: true, course: true },
  });
  return new Map(
    rows.flatMap((row) =>
      isChoiceCourse(row.course)
        ? [[row.date.toISOString().slice(0, 10), row.course] as const]
        : [],
    ),
  );
}

/** The published menu's row for one date (the newest menu covering it wins). */
export async function getMenuDay(date: string): Promise<MenuDay | null> {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return null;
  const row = await db.mealMenu.findFirst({
    where: { weekStart: { lte: day }, weekEnd: { gte: day } },
    orderBy: [{ weekStart: "desc" }, { createdAt: "desc" }],
    select: { menu: true },
  });
  return dayFor(parseStoredMenu(row?.menu), date);
}
