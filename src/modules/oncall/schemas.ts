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

/** `YYYY-MM-DD` from a date input, as UTC midnight (how `@db.Date` is stored). */
const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date")
  .transform((value) => new Date(`${value}T00:00:00.000Z`))
  .refine((value) => !Number.isNaN(value.getTime()), "invalid_date");

export const rosterSchema = z
  .object({
    rosterId: optionalText(40),
    weekStart: dateInput,
    weekEnd: dateInput,
    notes: optionalText(300),
    mediaId: z.string().trim().min(1, "file_required").max(40),
  })
  .refine((value) => value.weekEnd >= value.weekStart, {
    message: "ends_before_start",
    path: ["weekEnd"],
  })
  .refine(
    (value) =>
      value.weekEnd.getTime() - value.weekStart.getTime() <= MAX_ROSTER_DAYS * DAY_MS,
    { message: "too_long", path: ["weekEnd"] },
  );

export type RosterInput = z.infer<typeof rosterSchema>;

/** Stored form of the emergency contacts setting. */
export const storedContactsSchema = z.array(
  z.object({ label: z.string().min(1), phone: z.string().min(1) }),
);
