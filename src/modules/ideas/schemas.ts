import { z } from "zod";
import {
  IDEA_CATEGORIES,
  IDEA_DESCRIPTION_MAX,
  IDEA_RESPONSE_MAX,
  IDEA_STATUSES,
  IDEA_TITLE_MAX,
  MAX_IDEA_ATTACHMENTS,
} from "./access";

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

/** JSON array of uploaded asset ids, sent in a hidden field. */
const assetIdList = z.preprocess(
  (value) => {
    if (typeof value !== "string" || value.trim() === "") return [];
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  },
  z.array(z.string().min(1).max(40)).max(MAX_IDEA_ATTACHMENTS),
);

export const ideaSchema = z
  .object({
    title: z.string().trim().min(5).max(IDEA_TITLE_MAX),
    description: z.string().trim().min(20).max(IDEA_DESCRIPTION_MAX),
    category: z.enum(IDEA_CATEGORIES).default("GENERAL"),
    isAnonymous: checkbox,
    attachmentIds: assetIdList,
  })
  .refine((value) => !value.isAnonymous || value.attachmentIds.length === 0, {
    message: "anonymous_attachments",
    path: ["attachmentIds"],
  });

export type IdeaInput = z.infer<typeof ideaSchema>;

export const ideaReviewSchema = z.object({
  ideaId: z.string().min(1),
  status: z.enum(IDEA_STATUSES),
  response: z
    .string()
    .trim()
    .max(IDEA_RESPONSE_MAX)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .default(null),
});

export type IdeaReviewInput = z.infer<typeof ideaReviewSchema>;

export const ideaFilterSchema = z.object({
  view: z.enum(["public", "mine", "review"]).catch("public"),
  status: z.enum(IDEA_STATUSES).optional().catch(undefined),
  category: z.enum(IDEA_CATEGORIES).optional().catch(undefined),
});

export type IdeaFilter = z.infer<typeof ideaFilterSchema>;
