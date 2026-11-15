import { z } from "zod";

/**
 * Form date-times are entered in Mozambique wall time. Mozambique keeps UTC+2
 * all year (no daylight saving), so the offset is fixed. Parsing with the
 * server's own zone would be wrong on Vercel, which runs in UTC.
 */
const MAPUTO_OFFSET = "+02:00";
const TIME_ZONE = "Africa/Maputo";
const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function parseMaputoDateTime(value: string): Date | null {
  const match = LOCAL_PATTERN.exec(value.trim());
  if (!match) return null;
  const date = new Date(`${value.trim()}:00${MAPUTO_OFFSET}`);
  if (Number.isNaN(date.getTime())) return null;
  // Round-trip check rejects impossible dates such as 30 February.
  return toMaputoDateTimeLocal(date) === value.trim() ? date : null;
}

/** `datetime-local` value showing the date as Maputo wall time, or empty. */
export function toMaputoDateTimeLocal(value: Date | null | undefined): string {
  if (!value) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Zod field for a datetime-local input; empty means null unless required. */
export function maputoDateTimeSchema(required: boolean) {
  return z
    .string()
    .nullish()
    .transform((value, context) => {
      const text = value?.trim() ?? "";
      if (text === "") {
        if (required) context.addIssue({ code: "custom", message: "required" });
        return null;
      }
      const date = parseMaputoDateTime(text);
      if (!date) context.addIssue({ code: "custom", message: "invalid_date" });
      return date;
    });
}

/** Required datetime-local field typed as Date. */
export function requiredMaputoDateTime() {
  return maputoDateTimeSchema(true).pipe(z.date());
}

/** The calendar date in Mozambique at `moment`, as UTC midnight (how `@db.Date` is stored). */
export function maputoDate(moment: Date): Date {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
  })
    .format(moment)
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}
