/** Challenge lifecycle derived from stored dates (lazy scheduling, ADR-007). */

export type ChallengeState = "draft" | "scheduled" | "active" | "ended" | "closed";

export interface ChallengeTiming {
  publication: "DRAFT" | "PUBLISHED";
  startsAt: Date;
  endsAt: Date | null;
  closedAt: Date | null;
}

export function challengeState(challenge: ChallengeTiming, now: Date): ChallengeState {
  if (challenge.publication === "DRAFT") return "draft";
  if (challenge.closedAt && challenge.closedAt <= now) return "closed";
  if (challenge.startsAt > now) return "scheduled";
  if (challenge.endsAt && challenge.endsAt <= now) return "ended";
  return "active";
}

/** Employees see published challenges, including scheduled and finished ones. */
export function isVisibleToEmployees(challenge: ChallengeTiming): boolean {
  return challenge.publication === "PUBLISHED";
}

export type ParticipationBlock =
  "not_active" | "already_participating" | "full" | "no_attempts_left" | null;

export interface ParticipationCheck {
  state: ChallengeState;
  /** Status of the employee's own participation, if any. */
  ownStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
  /** Participations that hold a place (pending + approved). */
  takenPlaces: number;
  maxParticipants: number | null;
}

/**
 * Why an employee cannot submit now, or null when they can. A rejected
 * participation may be submitted again; pending or approved ones may not.
 */
export function participationBlock(check: ParticipationCheck): ParticipationBlock {
  if (check.state !== "active") return "not_active";
  if (check.ownStatus === "PENDING" || check.ownStatus === "APPROVED") {
    return "already_participating";
  }
  const holdsPlace = check.ownStatus !== null && check.ownStatus !== "REJECTED";
  if (
    !holdsPlace &&
    check.maxParticipants !== null &&
    check.takenPlaces >= check.maxParticipants
  ) {
    return "full";
  }
  return null;
}

/** XP of a challenge: its scoring rule when linked (and active), else its own value. */
export function effectiveXp(challenge: {
  xpReward: number;
  scoringRule: { xp: number; isActive: boolean } | null;
}): number {
  return challenge.scoringRule?.isActive ? challenge.scoringRule.xp : challenge.xpReward;
}

/** Hours before the deadline when the "deadline approaching" notice goes out. */
export const DEADLINE_REMINDER_HOURS = 48;

export function isDeadlineApproaching(
  challenge: ChallengeTiming,
  now: Date,
  hours = DEADLINE_REMINDER_HOURS,
): boolean {
  if (challengeState(challenge, now) !== "active" || !challenge.endsAt) return false;
  return challenge.endsAt.getTime() - now.getTime() <= hours * 3_600_000;
}
