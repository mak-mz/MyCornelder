/** How long a newly published table carries the "new" badge. */
export const FRESH_HOURS = 72;
const HOUR_MS = 3_600_000;

export interface RosterDates {
  weekStart: Date;
  weekEnd: Date;
  createdAt: Date;
}

export interface RosterHighlights<T> {
  /** The table covering today (the newest, if several do). */
  current: T | null;
  /** The nearest table that starts after today, e.g. next week's, sent on Friday. */
  upcoming: T | null;
}

/**
 * Picks the tables worth showing. `today` is Maputo's date at UTC midnight,
 * the same form as the stored `@db.Date` columns.
 */
export function rosterHighlights<T extends RosterDates>(
  rosters: readonly T[],
  today: Date,
): RosterHighlights<T> {
  const day = today.getTime();
  const current = rosters
    .filter((r) => r.weekStart.getTime() <= day && r.weekEnd.getTime() >= day)
    .toSorted(
      (a, b) =>
        b.weekStart.getTime() - a.weekStart.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )[0];
  const upcoming = rosters
    .filter((r) => r.weekStart.getTime() > day)
    .toSorted(
      (a, b) =>
        a.weekStart.getTime() - b.weekStart.getTime() ||
        b.createdAt.getTime() - a.createdAt.getTime(),
    )[0];
  return { current: current ?? null, upcoming: upcoming ?? null };
}

/** True while a table is newly published (shows the "new" badge). */
export function isFresh(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() <= FRESH_HOURS * HOUR_MS;
}

/** "9–15 nov." style range for `@db.Date` values (read in UTC). */
export function formatWeekRange(start: Date, end: Date, locale: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return format.formatRange(start, end);
}

/** `YYYY-MM-DD` for a date input, from a `@db.Date` value. */
export function toDateInput(value: Date): string {
  return value.toISOString().slice(0, 10);
}
