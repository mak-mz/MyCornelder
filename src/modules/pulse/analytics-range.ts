/**
 * Date range for the CdM Pulse statistics, in Maputo calendar days (UTC+2,
 * no daylight saving). Pure, so it is unit-tested directly.
 */

const MAPUTO_OFFSET_MS = 2 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_RANGE_DAYS = 30;
export const MAX_RANGE_DAYS = 366;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface AnalyticsRange {
  /** First instant included (Maputo midnight). */
  start: Date;
  /** First instant excluded (Maputo midnight after the last day). */
  end: Date;
  /** The same days as yyyy-mm-dd, for the date inputs and the export. */
  from: string;
  to: string;
  days: number;
}

/** Maputo midnight of a yyyy-mm-dd day, or null if the text is not a real date. */
export function maputoDayStart(value: string): Date | null {
  const match = DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return new Date(utc - MAPUTO_OFFSET_MS);
}

/** The Maputo calendar day containing an instant, as yyyy-mm-dd. */
export function maputoDay(instant: Date): string {
  return new Date(instant.getTime() + MAPUTO_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Reads ?from=&to= (inclusive days). Missing or invalid values fall back to
 * the last 30 days up to today; reversed dates are swapped; the span is
 * limited to a year so a report stays quick to compute.
 */
export function parseAnalyticsRange(
  input: { from?: string; to?: string },
  now: Date,
): AnalyticsRange {
  const today = maputoDayStart(maputoDay(now)) as Date;
  let last = (input.to && maputoDayStart(input.to)) || today;
  let first =
    (input.from && maputoDayStart(input.from)) ||
    new Date(last.getTime() - (DEFAULT_RANGE_DAYS - 1) * DAY_MS);
  if (first > last) [first, last] = [last, first];
  const span = Math.round((last.getTime() - first.getTime()) / DAY_MS) + 1;
  if (span > MAX_RANGE_DAYS)
    first = new Date(last.getTime() - (MAX_RANGE_DAYS - 1) * DAY_MS);
  const end = new Date(last.getTime() + DAY_MS);
  return {
    start: first,
    end,
    from: maputoDay(first),
    to: maputoDay(last),
    days: Math.round((end.getTime() - first.getTime()) / DAY_MS),
  };
}

/** Share as a whole percentage; 0 when there is nobody to divide by. */
export function percentage(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 100);
}
