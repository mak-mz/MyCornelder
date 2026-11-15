import { z } from "zod";
import { maputoDateTimeSchema, requiredMaputoDateTime } from "@/lib/maputo-time";
import { BADGE_CRITERIA } from "./badges";
import {
  CHALLENGE_SCOPES,
  CHALLENGE_TYPES,
  PLAY_ICON_KEYS,
  QUESTION_KINDS,
  VALIDATION_METHODS,
} from "./kinds";

const MAX_XP = 10_000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const id = z.string().trim().min(1).max(40);
const optionalId = optionalText(40);
const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());
const intField = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : value),
    z.coerce.number().int().min(min).max(max).nullable(),
  );

export const challengeSchema = z
  .object({
    challengeId: optionalId,
    title: z.string().trim().min(3).max(140),
    description: z.string().trim().min(10).max(600),
    instructions: optionalText(8000),
    requirements: optionalText(1000),
    categoryId: id,
    type: z.enum(CHALLENGE_TYPES),
    scope: z.enum(CHALLENGE_SCOPES),
    validationMethod: z.enum(VALIDATION_METHODS),
    scoringRuleId: optionalId,
    xpReward: intField(0, MAX_XP),
    startsAt: requiredMaputoDateTime(),
    endsAt: maputoDateTimeSchema(false),
    maxParticipants: optionalInt(1, 100_000),
    passingScore: optionalInt(0, 100),
    maxAttempts: intField(1, 20),
    coverMediaId: optionalId,
    isFeatured: checkbox,
  })
  .refine((value) => !value.endsAt || value.endsAt > value.startsAt, {
    message: "ends_before_start",
    path: ["endsAt"],
  });
export type ChallengeInput = z.infer<typeof challengeSchema>;

const questionOptions = z.array(z.string().trim().min(1).max(200)).min(2).max(6);

export const questionSchema = z
  .object({
    challengeId: id,
    questionId: optionalId,
    prompt: z.string().trim().min(5).max(500),
    kind: z.enum(QUESTION_KINDS),
    options: z.preprocess(
      (value) =>
        (Array.isArray(value) ? value : [value])
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => entry.trim())
          .filter((entry) => entry !== ""),
      questionOptions,
    ),
    correctIndex: intField(0, 5),
  })
  .refine((value) => value.correctIndex < value.options.length, {
    message: "correct_out_of_range",
    path: ["correctIndex"],
  });
export type QuestionInput = z.infer<typeof questionSchema>;

export const participationSchema = z.object({
  challengeId: id,
  note: optionalText(1000),
  evidenceMediaId: optionalId,
});
export type ParticipationInput = z.infer<typeof participationSchema>;

export const reviewSchema = z
  .object({
    participationId: id,
    decision: z.enum(["APPROVED", "REJECTED"]),
    reviewNote: optionalText(500),
  })
  .refine((value) => value.decision === "APPROVED" || value.reviewNote !== null, {
    message: "reason_required",
    path: ["reviewNote"],
  });
export type ReviewInput = z.infer<typeof reviewSchema>;

export const bonusSchema = z.object({
  userId: id,
  points: intField(1, 1000),
  reason: z.string().trim().min(5).max(300),
});
export type BonusInput = z.infer<typeof bonusSchema>;

export const adjustmentSchema = z
  .object({
    entryId: id,
    points: z.coerce.number().int().min(-MAX_XP).max(MAX_XP),
    reason: z.string().trim().min(5).max(300),
  })
  .refine((value) => value.points !== 0, { message: "zero", path: ["points"] });
export type AdjustmentInput = z.infer<typeof adjustmentSchema>;

export const badgeSchema = z
  .object({
    badgeId: optionalId,
    name: z.string().trim().min(3).max(80),
    description: z.string().trim().min(5).max(300),
    icon: z.enum(PLAY_ICON_KEYS),
    categoryId: optionalId,
    criterion: z.enum(BADGE_CRITERIA as unknown as readonly [string, ...string[]]),
    threshold: intField(1, 100_000),
    isActive: checkbox,
  })
  .refine(
    (value) => value.criterion !== "CATEGORY_COMPLETIONS" || value.categoryId !== null,
    { message: "category_required", path: ["categoryId"] },
  );
export type BadgeInput = z.infer<typeof badgeSchema>;

export const grantBadgeSchema = z.object({ userId: id, badgeId: id });

export const levelSchema = z.object({
  levelId: optionalId,
  name: z.string().trim().min(2).max(60),
  minimumXp: intField(0, 1_000_000),
  icon: z.enum(PLAY_ICON_KEYS),
  description: optionalText(300),
});
export type LevelInput = z.infer<typeof levelSchema>;

export const scoringRuleSchema = z.object({
  ruleId: optionalId,
  name: z.string().trim().min(3).max(120),
  xp: intField(0, MAX_XP),
  isActive: checkbox,
});
export type ScoringRuleInput = z.infer<typeof scoringRuleSchema>;

export const playSettingsSchema = z.object({
  individualLeaderboard: checkbox,
  departmentLeaderboard: checkbox,
});
export type PlaySettingsInput = z.infer<typeof playSettingsSchema>;
