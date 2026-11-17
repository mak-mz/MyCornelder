import { z } from "zod";

/**
 * The columns of the canteen's weekly menu, in the order the PDF lists them:
 * two main dishes, two side options and the diet dish.
 */
export const MEAL_COURSES = ["main1", "main2", "side1", "side2", "diet"] as const;
export type MealCourse = (typeof MEAL_COURSES)[number];

/** Longest text kept for one dish line, and most lines per cell. */
export const MAX_DISH_LENGTH = 120;
export const MAX_DISHES_PER_COURSE = 6;
export const MAX_NOTE_LENGTH = 500;
/** A menu covers at most a fortnight. */
export const MAX_MENU_DAYS = 14;
const DAY_MS = 86_400_000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const dishList = z
  .array(z.string().trim().max(MAX_DISH_LENGTH))
  .transform((dishes) => dishes.filter(Boolean).slice(0, MAX_DISHES_PER_COURSE));

const menuDaySchema = z.object({
  date: z.string().regex(DATE_PATTERN),
  main1: dishList,
  main2: dishList,
  side1: dishList,
  side2: dishList,
  diet: dishList,
});

/** One day of the menu; each course may list several items (one per line). */
export type MenuDay = z.infer<typeof menuDaySchema>;

/** Stored form of a menu; anything else is ignored. */
export const weeklyMenuSchema = z.object({
  days: z.array(menuDaySchema).max(MAX_MENU_DAYS),
  note: z.string().trim().max(MAX_NOTE_LENGTH).nullable(),
});

export type WeeklyMenu = z.infer<typeof weeklyMenuSchema>;

/** Days sorted by date, one entry per date (the last one wins), empty days dropped. */
export function normaliseMenu(menu: WeeklyMenu): WeeklyMenu {
  const byDate = new Map(menu.days.map((day) => [day.date, day]));
  const days = [...byDate.values()]
    .filter((day) => MEAL_COURSES.some((course) => day[course].length > 0))
    .toSorted((a, b) => a.date.localeCompare(b.date));
  return { days, note: menu.note || null };
}

/** Reads a stored menu, or null when it is missing or malformed. */
export function parseStoredMenu(value: unknown): WeeklyMenu | null {
  if (value === null || value === undefined) return null;
  const parsed = weeklyMenuSchema.safeParse(value);
  return parsed.success ? normaliseMenu(parsed.data) : null;
}

/** The first and last date a menu covers, as `YYYY-MM-DD`, or null when it has no days. */
export function menuSpan(menu: WeeklyMenu): { start: string; end: string } | null {
  const dates = menu.days.map((day) => day.date).toSorted();
  const start = dates[0];
  const end = dates.at(-1);
  return start && end ? { start, end } : null;
}

/** The menu's row for `date` (`YYYY-MM-DD`), or null. */
export function dayFor(menu: WeeklyMenu | null, date: string): MenuDay | null {
  return menu?.days.find((day) => day.date === date) ?? null;
}

/** Every date from `start` to `end` inclusive, as `YYYY-MM-DD` (UTC dates), capped. */
export function datesBetween(start: Date, end: Date): string[] {
  const count = Math.min(
    Math.floor((end.getTime() - start.getTime()) / DAY_MS) + 1,
    MAX_MENU_DAYS,
  );
  return Array.from({ length: Math.max(count, 0) }, (_, index) =>
    new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10),
  );
}

/** Form field holding one course of one day, e.g. `2026-11-16.main1`. */
export function dishFieldName(date: string, course: MealCourse): string {
  return `${date}.${course}`;
}

/** A menu as it arrives from the editor or the reader, before clean-up. */
export interface RawMenu {
  days: readonly ({ date: string } & Partial<Record<MealCourse, readonly string[]>>)[];
  note: string | null;
}

function cleanDishes(dishes: readonly string[] | undefined): string[] {
  return (dishes ?? [])
    .map((dish) => dish.trim().slice(0, MAX_DISH_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_DISHES_PER_COURSE);
}

/**
 * Turns raw input into a valid menu: over-long text is cut and days without a
 * proper date are dropped, rather than rejecting the whole week.
 */
export function cleanMenu(raw: RawMenu): WeeklyMenu {
  const days = raw.days
    .filter((day) => DATE_PATTERN.test(day.date))
    .slice(0, MAX_MENU_DAYS)
    .map((day) => ({
      date: day.date,
      main1: cleanDishes(day.main1),
      main2: cleanDishes(day.main2),
      side1: cleanDishes(day.side1),
      side2: cleanDishes(day.side2),
      diet: cleanDishes(day.diet),
    }));
  const note = raw.note?.trim().slice(0, MAX_NOTE_LENGTH) || null;
  return normaliseMenu({ days, note });
}

function linesOf(value: FormDataEntryValue | null): string[] {
  return typeof value === "string" ? value.split(/\r?\n/) : [];
}

/**
 * Builds a menu from the editor: one textarea per day and course, one item
 * per line. Only the given dates are read, so a form cannot add other days.
 */
export function menuFromForm(formData: FormData, dates: readonly string[]): WeeklyMenu {
  const note = formData.get("note");
  return cleanMenu({
    days: dates.map((date) => ({
      date,
      ...Object.fromEntries(
        MEAL_COURSES.map((course) => [
          course,
          linesOf(formData.get(dishFieldName(date, course))),
        ]),
      ),
    })),
    note: typeof note === "string" ? note : null,
  });
}
