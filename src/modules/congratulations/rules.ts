import { z } from "zod";

/** Days before and after the date during which colleagues can send congratulations. */
export const CONGRATULATION_WINDOW_DAYS = 7;
export const MAX_MESSAGE_LENGTH = 500;
const DAY_MS = 86_400_000;

export const OCCASIONS = ["BIRTHDAY", "WORK_ANNIVERSARY"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const congratulationSchema = z.object({
  recipientId: z.string().min(1),
  occasion: z.enum(OCCASIONS),
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
});

export type CongratulationInput = z.infer<typeof congratulationSchema>;

/**
 * The year of the occurrence of `date` (birth or hire date, UTC midnight) that
 * falls within the window around `today`, or null when none does. Covers the
 * turn of the year (a 2 January birthday seen on 30 December).
 */
export function celebrationYear(
  date: Date,
  today: Date,
  windowDays = CONGRATULATION_WINDOW_DAYS,
): number | null {
  const year = today.getUTCFullYear();
  for (const candidate of [year, year - 1, year + 1]) {
    const occurrence = Date.UTC(candidate, date.getUTCMonth(), date.getUTCDate());
    if (Math.abs(occurrence - today.getTime()) <= windowDays * DAY_MS) return candidate;
  }
  return null;
}

/** Work anniversaries count from the first full year. */
export function isValidOccasionYear(
  occasion: Occasion,
  date: Date,
  year: number,
): boolean {
  return occasion === "BIRTHDAY" || year > date.getUTCFullYear();
}
