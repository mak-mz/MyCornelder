import { maputoDate } from "@/lib/maputo-time";

const DAY_MS = 86_400_000;

export interface MonthGrid {
  /** Empty cells before day 1 in a Monday-first week. */
  leadingBlanks: number;
  days: number;
}

/** Shape of a month for a Monday-first calendar. `month` is 0–11. */
export function monthGrid(year: number, month: number): MonthGrid {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return {
    leadingBlanks: (first + 6) % 7,
    days: new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  };
}

/** Days of the month (1-based, sorted) on which any event runs, in Maputo time. */
export function eventDaysInMonth(
  events: readonly { startsAt: Date; endsAt: Date }[],
  year: number,
  month: number,
): number[] {
  const monthStart = Date.UTC(year, month, 1);
  const monthEnd = Date.UTC(year, month + 1, 1) - DAY_MS;
  const days = new Set<number>();
  for (const event of events) {
    const first = Math.max(maputoDate(event.startsAt).getTime(), monthStart);
    const last = Math.min(maputoDate(event.endsAt).getTime(), monthEnd);
    for (let day = first; day <= last; day += DAY_MS) {
      days.add(new Date(day).getUTCDate());
    }
  }
  return [...days].toSorted((a, b) => a - b);
}
