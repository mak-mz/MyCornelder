/**
 * CdM Pulse constants shared by server and client code. Kept out of the
 * "use server" action files, which may only export async functions.
 */

/** Fixed set of reactions; rendered with icons, never emoji. */
export const PULSE_REACTIONS = ["like", "celebrate", "support", "insightful"] as const;
export type PulseReactionKind = (typeof PULSE_REACTIONS)[number];

export const POST_KINDS = ["POST", "ANNOUNCEMENT", "QUESTION"] as const;
export type ComposerPostKind = (typeof POST_KINDS)[number];

export const REPORT_REASONS = [
  "spam",
  "offensive",
  "harassment",
  "confidential",
  "misinformation",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const POST_BODY_MAX = 3000;
export const COMMENT_BODY_MAX = 1000;
export const REPORT_DETAILS_MAX = 500;
/** Photos per post; at most one of them may be a video. */
export const MAX_POST_MEDIA = 6;
export const MAX_POST_VIDEOS = 1;
export const MAX_MENTIONS = 20;
export const FEED_PAGE_SIZE = 10;
/** Latest top-level comments shown under a post in the feed. */
export const FEED_COMMENT_PREVIEW = 2;
export const SEARCH_MAX_LENGTH = 100;

/**
 * Rate limits, counted in the database so they hold across serverless
 * instances (the in-memory limiter only sees one instance).
 */
export const RATE_LIMITS = {
  posts: { max: 10, windowMs: 60 * 60 * 1000 },
  comments: { max: 30, windowMs: 10 * 60 * 1000 },
  reports: { max: 20, windowMs: 24 * 60 * 60 * 1000 },
} as const;

/** Shortest text that counts as "relevant content" for participation points. */
export const REWARD_MIN_BODY = 20;

/**
 * Points go to substantive posts only (some text or a photo), never to
 * one-word posts, so posting more is not a way to collect points.
 */
export function isRewardablePost(body: string, mediaCount: number): boolean {
  const words = body.replace(/@\[[^\]]*\]\([a-z0-9]+\)/g, " ").trim();
  return words.length >= REWARD_MIN_BODY || mediaCount > 0;
}

/** Error codes thrown by the service and translated by the actions. */
export const PULSE_ERROR_CODES = [
  "not_found",
  "forbidden",
  "rate_limited",
  "invalid_media",
  "not_member",
  "already_reported",
  "own_content",
  "last_admin",
] as const;
export type PulseErrorCode = (typeof PULSE_ERROR_CODES)[number];

export class PulseError extends Error {
  readonly code: PulseErrorCode;

  constructor(code: PulseErrorCode) {
    super(`CdM Pulse: ${code}`);
    this.name = "PulseError";
    this.code = code;
  }
}
