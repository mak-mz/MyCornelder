import type { Prisma } from "@/generated/prisma/client";
import type { PulseIdeaStatus } from "@/generated/prisma/enums";
import { type Principal, can } from "@/modules/authorization/policy";

/**
 * Ideas and suggestions (CdM Pulse). Rules, in one place:
 * - everyone with ideas:submit may submit; reviewers (ideas:review) see all;
 * - authors always see their own (non-anonymous) ideas;
 * - ideas that were approved, are being implemented or are done are shown to
 *   everyone, so colleagues see what came of the suggestions;
 * - anonymous ideas store no author at all (like anonymous feedback), so not
 *   even reviewers can tell who sent them; they earn no points and cannot
 *   carry attachments (an upload would record who uploaded it).
 */

export const IDEA_CATEGORIES = [
  "OPERATIONS",
  "SAFETY",
  "CUSTOMER",
  "WELLBEING",
  "ENVIRONMENT",
  "TECHNOLOGY",
  "GENERAL",
] as const;

export const IDEA_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "APPROVED",
  "IN_PROGRESS",
  "COMPLETED",
  "NOT_APPROVED",
] as const satisfies readonly PulseIdeaStatus[];

/** Statuses everyone may see (the outcome is shared with the company). */
export const PUBLIC_IDEA_STATUSES = [
  "APPROVED",
  "IN_PROGRESS",
  "COMPLETED",
] as const satisfies readonly PulseIdeaStatus[];

export const MAX_IDEA_ATTACHMENTS = 3;
export const IDEA_TITLE_MAX = 140;
export const IDEA_DESCRIPTION_MAX = 4000;
export const IDEA_RESPONSE_MAX = 2000;
/** Submissions per employee per hour (anonymous ones included). */
export const IDEA_RATE_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 } as const;

export function isPublicIdeaStatus(status: PulseIdeaStatus): boolean {
  return (PUBLIC_IDEA_STATUSES as readonly PulseIdeaStatus[]).includes(status);
}

export interface IdeaVisibilityFacts {
  status: PulseIdeaStatus;
  authorId: string | null;
}

export function canViewIdea(principal: Principal, idea: IdeaVisibilityFacts): boolean {
  if (can(principal, "ideas:review")) return true;
  if (idea.authorId !== null && idea.authorId === principal.userId) return true;
  return isPublicIdeaStatus(idea.status);
}

/** The `where` equivalent of `canViewIdea`, for lists. */
export function visibleIdeaWhere(principal: Principal): Prisma.PulseIdeaWhereInput {
  if (can(principal, "ideas:review")) return {};
  return {
    OR: [{ authorId: principal.userId }, { status: { in: [...PUBLIC_IDEA_STATUSES] } }],
  };
}

/** `ID-2026-00042`: readable, unique per year, carries no author information. */
export function ideaReference(year: number, sequence: number): string {
  return `ID-${year}-${String(sequence).padStart(5, "0")}`;
}

export type IdeaErrorCode = "forbidden" | "not_found" | "rate_limited" | "invalid_media";

export class IdeaError extends Error {
  constructor(readonly code: IdeaErrorCode) {
    super(`idea: ${code}`);
    this.name = "IdeaError";
  }
}
