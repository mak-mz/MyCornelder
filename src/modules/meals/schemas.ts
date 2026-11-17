import { z } from "zod";
import { parseDateInput } from "@/modules/oncall/schemas";
import { MAX_MENU_DAYS } from "./menu";

const DAY_MS = 86_400_000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

/** Optional: dates read from the menu itself take precedence over the form's. */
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

export const menuUploadSchema = z.object({
  menuId: optionalText(40),
  weekStart: dateInput,
  weekEnd: dateInput,
  notes: optionalText(300),
  mediaId: z.string().trim().min(1, "file_required").max(40),
});

export type MenuUploadInput = z.infer<typeof menuUploadSchema>;

/** Why a menu's dates cannot be saved, as a message code, or null when they are fine. */
export function menuWeekError(
  start: Date | null,
  end: Date | null,
): "invalid_date" | "ends_before_start" | "too_long" | null {
  if (!start || !end) return "invalid_date";
  if (end < start) return "ends_before_start";
  if ((end.getTime() - start.getTime()) / DAY_MS >= MAX_MENU_DAYS) return "too_long";
  return null;
}
