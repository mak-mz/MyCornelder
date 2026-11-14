import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

export const updateOwnProfileSchema = z.object({
  phoneExt: optionalText(10),
  mobilePhone: optionalText(30),
  bio: optionalText(1000),
  /** Comma-separated in the form; stored as a lower-cased, de-duplicated array. */
  skills: z
    .string()
    .trim()
    .max(500)
    .transform((value) =>
      [
        ...new Set(
          value
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean),
        ),
      ].slice(0, 20),
    ),
  showBirthday: checkbox,
  showMobilePhone: checkbox,
  showHireDate: checkbox,
  locale: z.enum(["pt", "en"]),
});

export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
