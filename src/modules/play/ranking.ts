/** Leaderboard periods and ranking. Pure: dates are Maputo wall time (UTC+2). */

export const RANKING_PERIODS = ["month", "previous", "year", "all"] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];

export function isRankingPeriod(value: unknown): value is RankingPeriod {
  return (
    typeof value === "string" && (RANKING_PERIODS as readonly string[]).includes(value)
  );
}

const MAPUTO_OFFSET_HOURS = 2;

interface MaputoParts {
  year: number;
  /** 1–12 */
  month: number;
}

function maputoParts(date: Date): MaputoParts {
  const shifted = new Date(date.getTime() + MAPUTO_OFFSET_HOURS * 3_600_000);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 };
}

/** Instant of midnight on the 1st of a Maputo month (month may overflow). */
function maputoMonthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1, -MAPUTO_OFFSET_HOURS));
}

/** "YYYY-MM" of the date in Maputo. */
export function maputoMonthKey(date: Date): string {
  const { year, month } = maputoParts(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

export interface PeriodRange {
  /** Inclusive; null = since the beginning. */
  from: Date | null;
  /** Exclusive; null = up to now. */
  to: Date | null;
}

export function periodRange(period: RankingPeriod, now: Date): PeriodRange {
  const { year, month } = maputoParts(now);
  switch (period) {
    case "month":
      return {
        from: maputoMonthStart(year, month),
        to: maputoMonthStart(year, month + 1),
      };
    case "previous":
      return {
        from: maputoMonthStart(year, month - 1),
        to: maputoMonthStart(year, month),
      };
    case "year":
      return { from: maputoMonthStart(year, 1), to: maputoMonthStart(year + 1, 1) };
    case "all":
    default:
      return { from: null, to: null };
  }
}

/** "YYYY-MM" of the previous Maputo month, for publishing monthly rankings. */
export function previousMonthKey(now: Date): string {
  const range = periodRange("previous", now);
  return maputoMonthKey(range.from ?? now);
}

/** The range of a "YYYY-MM" key, or null when malformed. */
export function monthKeyRange(key: string): PeriodRange | null {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { from: maputoMonthStart(year, month), to: maputoMonthStart(year, month + 1) };
}

/** The last `count` Maputo months ending with the current one, oldest first. */
export function recentMonthKeys(now: Date, count: number): string[] {
  const { year, month } = maputoParts(now);
  return Array.from({ length: count }, (_, index) =>
    maputoMonthKey(maputoMonthStart(year, month - (count - 1 - index))),
  );
}

export interface ScoreRow {
  id: string;
  xp: number;
}

export type Ranked<T> = T & { position: number };

/**
 * Standard competition ranking ("1, 2, 2, 4"): equal XP shares a position.
 * Rows with no XP in the period are left out. Ties keep a stable order by id.
 */
export function rankRows<T extends ScoreRow>(rows: readonly T[]): Ranked<T>[] {
  const sorted = rows
    .filter((row) => row.xp > 0)
    .sort((a, b) => b.xp - a.xp || a.id.localeCompare(b.id));
  return sorted.reduce<Ranked<T>[]>((acc, row, index) => {
    const previous = acc[index - 1];
    const position = previous && previous.xp === row.xp ? previous.position : index + 1;
    return [...acc, { ...row, position }];
  }, []);
}
