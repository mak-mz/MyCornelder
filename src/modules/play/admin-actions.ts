"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  type ActionResult,
  failure,
  formDataToObject,
  success,
  zodFieldErrors,
} from "@/lib/actions";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { ForbiddenError } from "@/modules/authorization/policy";
import {
  deleteChallenge,
  deleteLevel,
  deleteQuestion,
  publishMonthlyRanking,
  saveBadge,
  saveChallenge,
  saveLevel,
  saveQuestion,
  saveScoringRule,
  setChallengeClosed,
  setChallengePublication,
} from "./admin-service";
import { PlayError } from "./kinds";
import { monthKeyRange } from "./ranking";
import {
  adjustmentSchema,
  badgeSchema,
  bonusSchema,
  challengeSchema,
  grantBadgeSchema,
  levelSchema,
  playSettingsSchema,
  questionSchema,
  reviewSchema,
  scoringRuleSchema,
} from "./schemas";
import { adjustXpEntry, awardBonusXp, grantBadge, reviewParticipation } from "./service";
import { savePlaySettings } from "./settings";

/** CdM Play administration actions. The service re-checks every permission. */

function errorCode(error: unknown, context: string): string {
  if (error instanceof PlayError) return error.code;
  if (error instanceof ForbiddenError) return "forbidden";
  logger.error(context, error);
  return "generic";
}

async function errorText(code: string): Promise<string> {
  const t = await getTranslations("play.errors");
  return t.has(code) ? t(code) : t("generic");
}

/** Field errors from Zod carry message codes; show them in the user's language. */
async function fieldErrors(
  raw: Record<string, string[]>,
): Promise<Record<string, string[]>> {
  const [t, labels] = await Promise.all([
    getTranslations("play.fieldErrors"),
    getTranslations("play.fields"),
  ]);
  return Object.fromEntries(
    Object.entries(raw).map(([field, codes]) => {
      const label = labels.has(field) ? labels(field) : field;
      const text = (code: string) => {
        if (t.has(code)) return t(code);
        if (code.startsWith("Too small")) return t("tooSmall");
        if (code.startsWith("Too big")) return t("tooBig");
        return t("invalid");
      };
      return [field, codes.map((code) => `${label}: ${text(code)}`)];
    }),
  );
}

function refresh(): void {
  revalidatePath("/play", "layout");
}

// ───────────── Challenges ─────────────

export async function saveChallengeAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = challengeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  let id = "";
  try {
    id = await saveChallenge(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.challenge_save_failed")));
  }
  refresh();
  redirect(`/play/admin/challenges/${id}?notice=saved`);
}

type ChallengeCommand = "publish" | "unpublish" | "close" | "reopen" | "delete";

export async function challengeCommandAction(
  challengeId: string,
  command: ChallengeCommand,
): Promise<void> {
  const user = await requirePermission("play:manage");
  let error = "";
  try {
    if (command === "publish")
      await setChallengePublication(user.principal, challengeId, true);
    if (command === "unpublish")
      await setChallengePublication(user.principal, challengeId, false);
    if (command === "close") await setChallengeClosed(user.principal, challengeId, true);
    if (command === "reopen")
      await setChallengeClosed(user.principal, challengeId, false);
    if (command === "delete") await deleteChallenge(user.principal, challengeId);
  } catch (caught: unknown) {
    error = errorCode(caught, "play.challenge_command_failed");
  }
  refresh();
  if (command === "delete" && !error) redirect("/play/admin/challenges?notice=deleted");
  redirect(
    `/play/admin/challenges/${challengeId}?${error ? `error=${error}` : `notice=${command}`}`,
  );
}

export async function saveQuestionAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const raw = { ...formDataToObject(formData), options: formData.getAll("options") };
  const parsed = questionSchema.safeParse(raw);
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await saveQuestion(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.question_save_failed")));
  }
  refresh();
  return success(undefined);
}

export async function deleteQuestionAction(
  challengeId: string,
  questionId: string,
): Promise<void> {
  const user = await requirePermission("play:manage");
  try {
    await deleteQuestion(user.principal, challengeId, questionId);
  } catch (error: unknown) {
    logger.error("play.question_delete_failed", error);
  }
  refresh();
}

// ───────────── Submissions and XP ─────────────

export async function reviewSubmissionAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:validate");
  const parsed = reviewSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await reviewParticipation(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.review_failed")));
  }
  refresh();
  return success(undefined);
}

export async function awardBonusAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = bonusSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await awardBonusXp(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.bonus_failed")));
  }
  refresh();
  return success(undefined);
}

export async function adjustEntryAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = adjustmentSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await adjustXpEntry(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.adjust_failed")));
  }
  refresh();
  return success(undefined);
}

export async function grantBadgeAction(formData: FormData): Promise<void> {
  const user = await requirePermission("play:manage");
  const parsed = grantBadgeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) redirect("/play/admin/employees?error=invalid");
  let error = "";
  try {
    await grantBadge(user.principal, parsed.data.userId, parsed.data.badgeId);
  } catch (caught: unknown) {
    error = errorCode(caught, "play.grant_failed");
  }
  refresh();
  redirect(
    `/play/admin/employees/${parsed.data.userId}?${error ? `error=${error}` : "notice=badge"}`,
  );
}

// ───────────── Badges, levels, rules and settings ─────────────

export async function saveBadgeAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = badgeSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await saveBadge(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.badge_save_failed")));
  }
  refresh();
  redirect("/play/admin/badges?notice=saved");
}

export async function saveLevelAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = levelSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await saveLevel(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.level_save_failed")));
  }
  refresh();
  return success(undefined);
}

export async function deleteLevelAction(levelId: string): Promise<void> {
  const user = await requirePermission("play:manage");
  let error = "";
  try {
    await deleteLevel(user.principal, levelId);
  } catch (caught: unknown) {
    error = errorCode(caught, "play.level_delete_failed");
  }
  refresh();
  redirect(`/play/admin/rules?${error ? `error=${error}` : "notice=deleted"}`);
}

export async function saveScoringRuleAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = scoringRuleSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) {
    return failure(
      await errorText("invalid"),
      await fieldErrors(zodFieldErrors(parsed.error)),
    );
  }
  try {
    await saveScoringRule(user.principal, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.rule_save_failed")));
  }
  refresh();
  return success(undefined);
}

export async function savePlaySettingsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("play:manage");
  const parsed = playSettingsSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return failure(await errorText("invalid"));
  try {
    await savePlaySettings(user.id, parsed.data);
  } catch (error: unknown) {
    return failure(await errorText(errorCode(error, "play.settings_failed")));
  }
  refresh();
  return success(undefined);
}

export async function publishRankingAction(formData: FormData): Promise<void> {
  const user = await requirePermission("play:manage");
  const period = String(formData.get("period") ?? "");
  const range = monthKeyRange(period);
  let error = range ? "" : "invalid";
  if (range?.from) {
    const format = await getFormatter({ locale: "pt" });
    const label = format.dateTime(range.from, {
      month: "long",
      year: "numeric",
      timeZone: "Africa/Maputo",
    });
    try {
      await publishMonthlyRanking(user.principal, period, label);
    } catch (caught: unknown) {
      error = errorCode(caught, "play.ranking_publish_failed");
    }
  }
  refresh();
  redirect(`/play/admin/settings?${error ? `error=${error}` : "notice=published"}`);
}
