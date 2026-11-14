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
