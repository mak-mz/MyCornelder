import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

/** Comma-separated in the form; stored as a lower-cased, de-duplicated array. */
const tagList = z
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
  );

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

export const updateOwnProfileSchema = z.object({
  phoneExt: optionalText(10),
  mobilePhone: optionalText(30),
  bio: optionalText(1000),
  skills: tagList,
  /** Professional interests (CdM Pulse); absent in older forms means none. */
  interests: tagList.default([]),
  showBirthday: checkbox,
  showMobilePhone: checkbox,
  showHireDate: checkbox,
  locale: z.enum(["pt", "en"]),
});

export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
