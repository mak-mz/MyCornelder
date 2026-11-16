import { z } from "zod";

export const RECOGNITION_KINDS = [
  "ACHIEVEMENT",
  "THANK_YOU",
  "TEAM_MILESTONE",
  "WORK_ANNIVERSARY",
  "BIRTHDAY",
] as const;

export const recognitionSchema = z.object({
  kind: z.enum(RECOGNITION_KINDS).default("THANK_YOU"),
  title: z.string().trim().min(3).max(140),
  body: z
    .string()
    .trim()
    .max(1500)
    .transform((value) => (value === "" ? null : value))
    .nullable(),
  recipientId: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .nullable(),
  /** Admin-managed category (teamwork, safety…); optional. */
  categoryId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null)),
  /** Optional photo (MediaAsset id), stored as WebP. */
  imageId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null)),
});

export type RecognitionInput = z.infer<typeof recognitionSchema>;

export const moderationSchema = z.object({
  postId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export const highlightSchema = z.object({
  postId: z.string().min(1),
  highlighted: z.enum(["true", "false"]).transform((value) => value === "true"),
});

export const CATEGORY_NAME_MAX = 60;

export const categorySchema = z.object({
  /** Empty when creating a new category. */
  categoryId: z
    .string()
    .trim()
    .nullish()
    .transform((value) => (value ? value : null)),
  name: z.string().trim().min(2).max(CATEGORY_NAME_MAX),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.preprocess((value) => value === "on" || value === true, z.boolean()),
});

export type CategoryInput = z.infer<typeof categorySchema>;
