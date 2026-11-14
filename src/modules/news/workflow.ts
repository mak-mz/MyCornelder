import type { ContentStatus } from "@/generated/prisma/enums";

/**
 * Editorial workflow. Authors can move drafts to review and back; only
 * publishers can publish, schedule or archive.
 */
const AUTHOR_TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  DRAFT: ["IN_REVIEW"],
  IN_REVIEW: ["DRAFT"],
  SCHEDULED: [],
  PUBLISHED: [],
  ARCHIVED: [],
};

const PUBLISHER_TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  DRAFT: ["IN_REVIEW", "SCHEDULED", "PUBLISHED"],
  IN_REVIEW: ["DRAFT", "SCHEDULED", "PUBLISHED"],
  SCHEDULED: ["DRAFT", "PUBLISHED"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: ["DRAFT"],
};

export function allowedTransitions(
  current: ContentStatus,
  canPublish: boolean,
): readonly ContentStatus[] {
  return (canPublish ? PUBLISHER_TRANSITIONS : AUTHOR_TRANSITIONS)[current];
}

export function canTransition(
  current: ContentStatus,
  next: ContentStatus,
  canPublish: boolean,
): boolean {
  return allowedTransitions(current, canPublish).includes(next);
}

export interface TransitionData {
  status: ContentStatus;
  publishedAt?: Date | null;
  scheduledFor?: Date | null;
  archivedAt?: Date | null;
}

/** Field updates implied by entering a status. */
export function transitionData(
  next: ContentStatus,
  now: Date,
  scheduledFor: Date | null,
): TransitionData {
  switch (next) {
    case "PUBLISHED":
      return { status: next, publishedAt: now, scheduledFor: null, archivedAt: null };
    case "SCHEDULED":
      return { status: next, scheduledFor, publishedAt: null, archivedAt: null };
    case "ARCHIVED":
      return { status: next, archivedAt: now };
    default:
      return { status: next, publishedAt: null, scheduledFor: null, archivedAt: null };
  }
}
