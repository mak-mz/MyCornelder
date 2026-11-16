/**
 * CdM Play constants shared by server and client code. Kept out of the
 * "use server" action files, which may only export async functions.
 */

export const CHALLENGE_TYPES = ["QUIZ", "PARTICIPATION", "KNOWLEDGE"] as const;
export type ChallengeType = (typeof CHALLENGE_TYPES)[number];

export const CHALLENGE_SCOPES = ["INDIVIDUAL", "DEPARTMENT"] as const;
export type ChallengeScope = (typeof CHALLENGE_SCOPES)[number];

export const VALIDATION_METHODS = ["QUIZ", "APPROVAL"] as const;
export type ValidationMethod = (typeof VALIDATION_METHODS)[number];

export const QUESTION_KINDS = ["SINGLE_CHOICE", "TRUE_FALSE"] as const;

export const XP_SOURCES = ["CHALLENGE", "BONUS", "ADJUSTMENT", "ACTIVITY"] as const;
export type XpSource = (typeof XP_SOURCES)[number];

/** Icon keys administrators may pick for levels, categories and badges. */
export const PLAY_ICON_KEYS = [
  "award",
  "medal",
  "trophy",
  "crown",
  "star",
  "gem",
  "target",
  "flag",
  "rocket",
  "sprout",
  "compass",
  "users",
  "hand-helping",
  "hand-heart",
  "anchor",
  "ship",
  "container",
  "hard-hat",
  "shield-check",
  "heart-pulse",
  "droplet",
  "graduation-cap",
  "book-open",
  "lightbulb",
  "leaf",
  "recycle",
  "party-popper",
  "footprints",
  "calendar-check",
  "list-checks",
] as const;
export type PlayIconKey = (typeof PLAY_ICON_KEYS)[number];

/** Validation follows the type, except knowledge challenges, which choose. */
export function validationFor(
  type: ChallengeType,
  requested: ValidationMethod,
): ValidationMethod {
  if (type === "QUIZ") return "QUIZ";
  if (type === "PARTICIPATION") return "APPROVAL";
  return requested;
}

/** Error codes thrown by the service and translated by the actions. */
export const PLAY_ERROR_CODES = [
  "not_found",
  "not_active",
  "already_participating",
  "full",
  "no_attempts_left",
  "wrong_method",
  "already_reviewed",
  "own_submission",
  "own_xp",
  "invalid_evidence",
  "already_published",
  "no_questions",
  "has_participations",
  "invalid_levels",
  "base_level",
] as const;
export type PlayErrorCode = (typeof PLAY_ERROR_CODES)[number];

export class PlayError extends Error {
  readonly code: PlayErrorCode;

  constructor(code: PlayErrorCode) {
    super(`CdM Play: ${code}`);
    this.name = "PlayError";
    this.code = code;
  }
}
