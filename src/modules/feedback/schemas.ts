import { z } from "zod";

const optionalId = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable();

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

export const FEEDBACK_STATUSES = [
  "RECEIVED",
  "UNDER_REVIEW",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

export const submitFeedbackSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(5000),
  categoryId: optionalId,
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  isAnonymous: checkbox,
});

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;

export const reviewStatusSchema = z.object({
  feedbackId: z.string().min(1),
  status: z.enum(FEEDBACK_STATUSES),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  assigneeId: optionalId,
});

export const feedbackCommentSchema = z.object({
  feedbackId: z.string().min(1),
  body: z.string().trim().min(2).max(3000),
  isInternal: checkbox,
});
