import { z } from "zod";
import { maputoDateTimeSchema } from "@/lib/maputo-time";
import { ROLE_KEYS } from "@/modules/authorization/permissions";

/** Blank or absent (field not rendered) both mean "none". */
const optionalId = z
  .string()
  .trim()
  .nullish()
  .transform((value) => (value ? value : null));

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

const multi = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.string().min(1)).max(50),
);

/** Scheduling time typed in Maputo wall time (see maputo-time.ts). */
const optionalDateTime = maputoDateTimeSchema(false);

export const articleSchema = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(10).max(400),
  body: z.string().trim().min(10).max(50_000),
  categoryId: optionalId,
  departmentId: optionalId,
  /** Uploaded cover image or WebM video (MediaAsset id). */
  featuredImageId: optionalId,
  urgency: z.enum(["NORMAL", "IMPORTANT", "URGENT"]).default("NORMAL"),
  isFeatured: checkbox,
  isPinned: checkbox,
  requiresReadConfirm: checkbox,
  allowComments: checkbox,
  allowReactions: checkbox,
  /** Comma-separated tag names. */
  tags: z
    .string()
    .trim()
    .max(300)
    .default("")
    .transform((value) =>
      [
        ...new Set(
          value
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        ),
      ].slice(0, 10),
    ),
  audienceMode: z.enum(["all", "department", "location", "role"]).default("all"),
  audienceDepartmentIds: multi,
  audienceLocationIds: multi,
  audienceRoleKeys: multi.pipe(z.array(z.enum(ROLE_KEYS as [string, ...string[]]))),
  scheduledFor: optionalDateTime,
});

export type ArticleInput = z.infer<typeof articleSchema>;

export const statusChangeSchema = z.object({
  articleId: z.string().min(1),
  status: z.enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED"]),
  scheduledFor: optionalDateTime,
});
