import { z } from "zod";

/** Longest period one table may cover (a fortnight's roster still fits). */
export const MAX_ROSTER_DAYS = 31;
const DAY_MS = 86_400_000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

/** `YYYY-MM-DD` as UTC midnight (how `@db.Date` is stored), or null when invalid. */
export function parseDateInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Optional here: a PDF's own dates take precedence over the form's. */
const dateInput = z
  .string()
  .trim()
  .nullish()
  .transform((value, context) => {
    if (!value) return null;
    const date = parseDateInput(value);
    if (!date) context.addIssue({ code: "custom", message: "invalid_date" });
    return date;
  });

export const rosterSchema = z.object({
  rosterId: optionalText(40),
  weekStart: dateInput,
  weekEnd: dateInput,
  notes: optionalText(300),
  mediaId: z.string().trim().min(1, "file_required").max(40),
});

/** Why a week cannot be saved, as a message code, or null when it is fine. */
export function weekError(
  start: Date | null,
  end: Date | null,
): "invalid_date" | "ends_before_start" | "too_long" | null {
  if (!start || !end) return "invalid_date";
  if (end < start) return "ends_before_start";
  if (end.getTime() - start.getTime() > MAX_ROSTER_DAYS * DAY_MS) return "too_long";
  return null;
}

export type RosterInput = z.infer<typeof rosterSchema>;

/** Stored form of the emergency contacts setting. */
export const storedContactsSchema = z.array(
  z.object({ label: z.string().min(1), phone: z.string().min(1) }),
);

const nullableText = z.string().nullable();

/** Stored form of a table read from a PDF; anything else is ignored. */
export const storedTableSchema = z.object({
  title: z.string(),
  week: z.number().nullable(),
  weekStart: nullableText,
  weekEnd: nullableText,
  sections: z.array(
    z.object({
      title: nullableText,
      rows: z.array(
        z.object({
          date: z.string(),
          shift: z.string(),
          name: z.string(),
          phone: nullableText,
          altPhone: nullableText,
          email: nullableText,
        }),
      ),
    }),
  ),
  contacts: z.array(
    z.object({
      group: nullableText,
      label: z.string(),
      phone: nullableText,
      note: nullableText,
      noteUrl: nullableText,
      email: nullableText,
    }),
  ),
});
