import { z } from "zod";
import {
  COMMENT_BODY_MAX,
  MAX_POST_MEDIA,
  POST_BODY_MAX,
  POST_KINDS,
  PULSE_REACTIONS,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  SEARCH_MAX_LENGTH,
} from "./constants";

const id = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{6,40}$/i);

/** Blank or absent both mean "none". */
const optionalId = z
  .string()
  .trim()
  .nullish()
  .transform((value) => (value ? value : null))
  .pipe(id.nullable());

const idList = z.preprocess(
  (value) =>
    value === undefined || value === "" ? [] : Array.isArray(value) ? value : [value],
  z
    .array(id)
    .max(MAX_POST_MEDIA)
    .refine((ids) => new Set(ids).size === ids.length, "duplicate"),
);

/** Normalises line endings and trims; keeps paragraphs. */
const body = (max: number) =>
  z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().max(max));

export const postSchema = z
  .object({
    body: body(POST_BODY_MAX),
    kind: z.enum(POST_KINDS).default("POST"),
    groupId: optionalId,
    mediaIds: idList,
  })
  .refine((post) => post.body.length > 0 || post.mediaIds.length > 0, {
    message: "empty",
    path: ["body"],
  })
  .refine((post) => post.kind === "POST" || post.body.length >= 3, {
    message: "too_short",
    path: ["body"],
  });
export type PostInput = z.infer<typeof postSchema>;

export const editPostSchema = z.object({
  postId: id,
  body: body(POST_BODY_MAX).pipe(z.string().min(1)),
});
export type EditPostInput = z.infer<typeof editPostSchema>;

export const commentSchema = z.object({
  postId: id,
  parentId: optionalId,
  body: body(COMMENT_BODY_MAX).pipe(z.string().min(1)),
});
export type CommentInput = z.infer<typeof commentSchema>;

export const reactionSchema = z.object({
  postId: id,
  /** "none" removes the viewer's reaction. */
  kind: z.enum([...PULSE_REACTIONS, "none"]),
});
export type ReactionInput = z.infer<typeof reactionSchema>;

export const reportSchema = z
  .object({
    postId: optionalId,
    commentId: optionalId,
    reason: z.enum(REPORT_REASONS),
    details: z
      .string()
      .trim()
      .max(REPORT_DETAILS_MAX)
      .nullish()
      .transform((value) => (value ? value : null)),
  })
  .refine((report) => Boolean(report.postId) !== Boolean(report.commentId), {
    message: "one_target",
    path: ["postId"],
  });
export type ReportInput = z.infer<typeof reportSchema>;

const FEED_FILTER_KINDS = ["POST", "ANNOUNCEMENT", "QUESTION", "RECOGNITION"] as const;

/** Feed filters from the URL; anything invalid is simply ignored. */
export const feedFilterSchema = z.object({
  q: z
    .string()
    .trim()
    .max(SEARCH_MAX_LENGTH)
    .catch("")
    .default("")
    .transform((value) => value.slice(0, SEARCH_MAX_LENGTH)),
  kind: z.enum(FEED_FILTER_KINDS).optional().catch(undefined),
  groupId: id.optional().catch(undefined),
  authorId: id.optional().catch(undefined),
  /** Keyset cursor: id of the last post on the previous page. */
  before: id.optional().catch(undefined),
});
export type FeedFilter = z.infer<typeof feedFilterSchema>;

// ───────────── Communities ─────────────

export const GROUP_NAME_MAX = 80;
export const GROUP_DESCRIPTION_MAX = 500;
export const MAX_INVITES = 50;

export const groupSchema = z.object({
  name: z.string().trim().min(3).max(GROUP_NAME_MAX),
  description: z.string().trim().max(GROUP_DESCRIPTION_MAX).default(""),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
  coverId: optionalId,
});
export type GroupInput = z.infer<typeof groupSchema>;

export const inviteSchema = z.object({
  groupId: id,
  userIds: z.preprocess(
    (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
    z.array(id).min(1).max(MAX_INVITES),
  ),
});
export type InviteInput = z.infer<typeof inviteSchema>;

export const memberRoleSchema = z.object({
  groupId: id,
  userId: id,
  role: z.enum(["ADMIN", "MEMBER"]),
});
export type MemberRoleInput = z.infer<typeof memberRoleSchema>;

export const moderationTargetSchema = z.object({
  kind: z.enum(["post", "comment"]),
  id,
});
export type ModerationTargetInput = z.infer<typeof moderationTargetSchema>;
