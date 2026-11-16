import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { newlyEarnedBadgeIds, statsFromCompletions } from "./badges";
import { challengeState, effectiveXp, participationBlock } from "./challenge-state";
import { PlayError } from "./kinds";
import { type Tx, type XpResult, recordXp } from "./ledger";
import {
  notifyBadges,
  notifyLevel,
  notifyNewSubmission,
  notifyReviewed,
  notifyXp,
} from "./notify";
import { type QuizAnswers, type QuizResult, scoreQuiz } from "./quiz";
import { maputoMonthKey } from "./ranking";
import type {
  AdjustmentInput,
  BonusInput,
  ParticipationInput,
  ReviewInput,
} from "./schemas";

/**
 * CdM Play business rules. XP is awarded only here, on the server; employees
 * never send amounts, and every privileged path checks permissions itself.
 */

function requirePermissionKey(
  principal: Principal,
  key: Parameters<typeof can>[1],
): void {
  if (!can(principal, key)) throw new ForbiddenError(key);
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Locks the challenge row so capacity checks and awards are serialised. */
async function lockChallenge(tx: Tx, challengeId: string) {
  await tx.$queryRaw`SELECT 1 FROM "gamification_challenges" WHERE "id" = ${challengeId} FOR UPDATE`;
  const challenge = await tx.playChallenge.findUnique({
    where: { id: challengeId },
    include: { scoringRule: { select: { xp: true, isActive: true } } },
  });
  if (!challenge || challenge.publication !== "PUBLISHED")
    throw new PlayError("not_found");
  return challenge;
}

async function takenPlaces(tx: Tx, challengeId: string): Promise<number> {
  return tx.playParticipation.count({
    where: { challengeId, status: { in: ["PENDING", "APPROVED"] } },
  });
}

// ───────────── Badges and follow-up notifications ─────────────

/** Awards every badge whose criteria are now met. Returns the new badge names. */
export async function awardEarnedBadges(userId: string): Promise<string[]> {
  const [completions, profile, badges, held] = await Promise.all([
    db.playParticipation.findMany({
      where: { userId, status: "APPROVED" },
      select: {
        completedAt: true,
        validatedAt: true,
        createdAt: true,
        challenge: { select: { categoryId: true, scope: true } },
      },
    }),
    db.playProfile.findUnique({ where: { userId }, select: { totalXp: true } }),
    db.playBadge.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        criterion: true,
        threshold: true,
        categoryId: true,
        isActive: true,
      },
    }),
    db.playUserBadge.findMany({ where: { userId }, select: { badgeId: true } }),
  ]);
  const stats = statsFromCompletions(
    completions.map((item) => ({
      completedAt: item.completedAt ?? item.validatedAt ?? item.createdAt,
      categoryId: item.challenge.categoryId,
      isTeam: item.challenge.scope === "DEPARTMENT",
    })),
    profile?.totalXp ?? 0,
    maputoMonthKey,
  );
  const earned = newlyEarnedBadgeIds(
    badges,
    stats,
    new Set(held.map((row) => row.badgeId)),
  );
  if (earned.length === 0) return [];
  const result = await db.playUserBadge.createMany({
    data: earned.map((badgeId) => ({ userId, badgeId })),
    skipDuplicates: true,
  });
  if (result.count === 0) return [];
  await writeAudit({
    action: "play.badge.awarded",
    entityType: "PlayUserBadge",
    metadata: { targetUserId: userId, badgeIds: earned },
  });
  return badges.filter((badge) => earned.includes(badge.id)).map((badge) => badge.name);
}

/** After any XP change: new badges and level-up notices. Never throws. */
export async function afterXpChange(userId: string, xp: XpResult): Promise<void> {
  try {
    const badgeNames = await awardEarnedBadges(userId);
    await notifyBadges(userId, badgeNames);
    if (xp.newLevel) await notifyLevel(userId, xp.newLevel.name);
  } catch (error: unknown) {
    logger.error("play.after_xp_failed", error, { userId });
  }
}

// ───────────── Participation (validator approval) ─────────────

export async function submitParticipation(
  principal: Principal,
  input: ParticipationInput,
): Promise<{ participationId: string }> {
  requirePermissionKey(principal, "play:participate");
  if (input.evidenceMediaId) {
    const media = await db.mediaAsset.findUnique({
      where: { id: input.evidenceMediaId },
      select: { uploadedById: true },
    });
    if (media?.uploadedById !== principal.userId) throw new PlayError("invalid_evidence");
  }

  let challengeTitle = "";
  let participationId = "";
  try {
    await db.$transaction(async (tx) => {
      const challenge = await lockChallenge(tx, input.challengeId);
      if (challenge.validationMethod !== "APPROVAL") throw new PlayError("wrong_method");
      const own = await tx.playParticipation.findUnique({
        where: {
          challengeId_userId: { challengeId: challenge.id, userId: principal.userId },
        },
        select: { id: true, status: true },
      });
      const block = participationBlock({
        state: challengeState(challenge, new Date()),
        ownStatus: own?.status ?? null,
        takenPlaces: await takenPlaces(tx, challenge.id),
        maxParticipants: challenge.maxParticipants,
      });
      if (block) throw new PlayError(block);

      const data = {
        status: "PENDING" as const,
        note: input.note,
        evidenceMediaId: input.evidenceMediaId,
        departmentId: principal.departmentId,
        validatedById: null,
        validatedAt: null,
        reviewNote: null,
        completedAt: null,
      };
      const saved = own
        ? await tx.playParticipation.update({
            where: { id: own.id },
            data,
            select: { id: true },
          })
        : await tx.playParticipation.create({
            data: { ...data, challengeId: challenge.id, userId: principal.userId },
            select: { id: true },
          });
      challengeTitle = challenge.title;
      participationId = saved.id;
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) throw new PlayError("already_participating");
    throw error;
  }

  await writeAudit({
    actorId: principal.userId,
    action: "play.participation.submit",
    entityType: "PlayParticipation",
    entityId: participationId,
    metadata: { challengeId: input.challengeId },
  });
  await notifyNewSubmission({ title: challengeTitle }, principal.userId);
  return { participationId };
}

export async function reviewParticipation(
  principal: Principal,
  input: ReviewInput,
): Promise<void> {
  requirePermissionKey(principal, "play:validate");
  const participation = await db.playParticipation.findUnique({
    where: { id: input.participationId },
    select: {
      id: true,
      userId: true,
      status: true,
      challenge: {
        select: {
          id: true,
          title: true,
          slug: true,
          xpReward: true,
          scoringRule: { select: { xp: true, isActive: true } },
        },
      },
    },
  });
  if (!participation) throw new PlayError("not_found");
  if (participation.userId === principal.userId) throw new PlayError("own_submission");
  if (participation.status !== "PENDING") throw new PlayError("already_reviewed");

  const xp = effectiveXp(participation.challenge);
  const now = new Date();
  let xpResult: XpResult | null = null;
  await db.$transaction(async (tx) => {
    // Conditional update: a second reviewer (or a double click) changes nothing.
    const claimed = await tx.playParticipation.updateMany({
      where: { id: participation.id, status: "PENDING" },
      data: {
        status: input.decision,
        validatedById: principal.userId,
        validatedAt: now,
        reviewNote: input.reviewNote,
        completedAt: input.decision === "APPROVED" ? now : null,
      },
    });
    if (claimed.count !== 1) throw new PlayError("already_reviewed");
    if (input.decision === "APPROVED" && xp > 0) {
      xpResult = await recordXp(tx, {
        userId: participation.userId,
        points: xp,
        source: "CHALLENGE",
        description: participation.challenge.title,
        participationId: participation.id,
        challengeId: participation.challenge.id,
        awardedById: principal.userId,
      });
    }
  });

  await writeAudit({
    actorId: principal.userId,
    action: `play.participation.${input.decision === "APPROVED" ? "approve" : "reject"}`,
    entityType: "PlayParticipation",
    entityId: participation.id,
    metadata: {
      targetUserId: participation.userId,
      xp: input.decision === "APPROVED" ? xp : 0,
    },
  });
  await notifyReviewed(
    participation.userId,
    participation.challenge,
    input.decision,
    { xp, reason: input.reviewNote },
    principal.userId,
  );
  if (input.decision === "APPROVED") {
    await afterXpChange(
      participation.userId,
      xpResult ?? { entryId: "", before: 0, after: 0, newLevel: null },
    );
  }
}

// ───────────── Quizzes ─────────────

export interface QuizOutcome extends QuizResult {
  xpAwarded: number;
  attemptsLeft: number;
}

export async function submitQuizAnswers(
  principal: Principal,
  challengeId: string,
  answers: QuizAnswers,
): Promise<QuizOutcome> {
  requirePermissionKey(principal, "play:participate");
  let outcome: QuizOutcome | null = null;
  let xpResult: XpResult | null = null;
  let challengeTitle = "";

  try {
    await db.$transaction(async (tx) => {
      const challenge = await lockChallenge(tx, challengeId);
      if (challenge.validationMethod !== "QUIZ") throw new PlayError("wrong_method");
      challengeTitle = challenge.title;
      const own = await tx.playParticipation.findUnique({
        where: { challengeId_userId: { challengeId, userId: principal.userId } },
        select: { status: true },
      });
      const block = participationBlock({
        state: challengeState(challenge, new Date()),
        ownStatus: own?.status ?? null,
        takenPlaces: await takenPlaces(tx, challengeId),
        maxParticipants: challenge.maxParticipants,
      });
      if (block) throw new PlayError(block);

      const previousAttempts = await tx.playQuizAttempt.count({
        where: { challengeId, userId: principal.userId },
      });
      if (previousAttempts >= challenge.maxAttempts)
        throw new PlayError("no_attempts_left");

      const questions = await tx.playQuizQuestion.findMany({
        where: { challengeId },
        orderBy: { displayOrder: "asc" },
      });
      if (questions.length === 0) throw new PlayError("no_questions");
      const result = scoreQuiz(
        questions.map((question) => ({
          id: question.id,
          prompt: question.prompt,
          kind: question.kind,
          options: Array.isArray(question.options) ? question.options.map(String) : [],
          correctIndex: question.correctIndex,
        })),
        answers,
        challenge.passingScore ?? 70,
      );
      const xp = result.passed ? effectiveXp(challenge) : 0;
      await tx.playQuizAttempt.create({
        data: {
          challengeId,
          userId: principal.userId,
          answers: { ...answers },
          score: result.score,
          passed: result.passed,
          xpAwarded: xp,
        },
      });

      if (result.passed) {
        const now = new Date();
        const participation = await tx.playParticipation.create({
          data: {
            challengeId,
            userId: principal.userId,
            departmentId: principal.departmentId,
            status: "APPROVED",
            validatedAt: now,
            completedAt: now,
          },
          select: { id: true },
        });
        if (xp > 0) {
          xpResult = await recordXp(tx, {
            userId: principal.userId,
            points: xp,
            source: "CHALLENGE",
            description: challenge.title,
            participationId: participation.id,
            challengeId,
          });
        }
      }
      outcome = {
        ...result,
        xpAwarded: xp,
        attemptsLeft: Math.max(0, challenge.maxAttempts - previousAttempts - 1),
      };
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) throw new PlayError("already_participating");
    throw error;
  }

  const final = outcome as QuizOutcome | null;
  if (!final) throw new PlayError("not_found");
  await writeAudit({
    actorId: principal.userId,
    action: "play.quiz.submit",
    entityType: "PlayChallenge",
    entityId: challengeId,
    metadata: { score: final.score, passed: final.passed, xp: final.xpAwarded },
  });
  if (final.passed && final.xpAwarded > 0) {
    await notifyXp(principal.userId, final.xpAwarded, challengeTitle);
    await afterXpChange(
      principal.userId,
      xpResult ?? { entryId: "", before: 0, after: 0, newLevel: null },
    );
  } else if (final.passed) {
    await afterXpChange(principal.userId, {
      entryId: "",
      before: 0,
      after: 0,
      newLevel: null,
    });
  }
  return final;
}

// ───────────── Manual awards and corrections ─────────────

export async function awardBonusXp(
  principal: Principal,
  input: BonusInput,
): Promise<void> {
  requirePermissionKey(principal, "play:manage");
  if (input.userId === principal.userId) throw new PlayError("own_xp");
  const target = await db.user.findFirst({
    where: { id: input.userId, status: "ACTIVE", deletedAt: null },
    select: { id: true },
  });
  if (!target) throw new PlayError("not_found");

  const xp = await db.$transaction((tx) =>
    recordXp(tx, {
      userId: input.userId,
      points: input.points,
      source: "BONUS",
      description: input.reason,
      awardedById: principal.userId,
    }),
  );
  await writeAudit({
    actorId: principal.userId,
    action: "play.xp.bonus",
    entityType: "PlayXpEntry",
    entityId: xp.entryId,
    metadata: { targetUserId: input.userId, points: input.points, reason: input.reason },
  });
  await notifyXp(input.userId, input.points, input.reason, principal.userId);
  await afterXpChange(input.userId, xp);
}

/** Corrects an entry with a new ADJUSTMENT row; the original stays untouched. */
export async function adjustXpEntry(
  principal: Principal,
  input: AdjustmentInput,
): Promise<void> {
  requirePermissionKey(principal, "play:manage");
  const original = await db.playXpEntry.findUnique({
    where: { id: input.entryId },
    select: { id: true, userId: true, challengeId: true },
  });
  if (!original) throw new PlayError("not_found");
  if (original.userId === principal.userId) throw new PlayError("own_xp");

  const xp = await db.$transaction((tx) =>
    recordXp(tx, {
      userId: original.userId,
      points: input.points,
      source: "ADJUSTMENT",
      description: input.reason,
      awardedById: principal.userId,
      challengeId: original.challengeId,
      correctsEntryId: original.id,
    }),
  );
  await writeAudit({
    actorId: principal.userId,
    action: "play.xp.adjust",
    entityType: "PlayXpEntry",
    entityId: xp.entryId,
    metadata: {
      targetUserId: original.userId,
      correctsEntryId: original.id,
      points: input.points,
      reason: input.reason,
    },
  });
  await notifyXp(original.userId, input.points, input.reason, principal.userId);
  await afterXpChange(original.userId, xp);
}

/** Administrators can grant any badge by hand (e.g. "MANUAL" ones). */
export async function grantBadge(
  principal: Principal,
  userId: string,
  badgeId: string,
): Promise<void> {
  requirePermissionKey(principal, "play:manage");
  if (userId === principal.userId) throw new PlayError("own_xp");
  const badge = await db.playBadge.findUnique({
    where: { id: badgeId },
    select: { name: true },
  });
  if (!badge) throw new PlayError("not_found");
  try {
    await db.playUserBadge.create({
      data: { userId, badgeId, awardedById: principal.userId },
    });
  } catch (error: unknown) {
    if (isUniqueViolation(error)) return;
    throw error;
  }
  await writeAudit({
    actorId: principal.userId,
    action: "play.badge.grant",
    entityType: "PlayUserBadge",
    metadata: { targetUserId: userId, badgeId },
  });
  await notifyBadges(userId, [badge.name]);
}

/** Employees choose whether their name appears on the individual leaderboard. */
export async function setLeaderboardVisibility(
  principal: Principal,
  visible: boolean,
): Promise<void> {
  requirePermissionKey(principal, "play:view");
  await db.playProfile.upsert({
    where: { userId: principal.userId },
    create: { userId: principal.userId, showOnLeaderboard: visible },
    update: { showOnLeaderboard: visible },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "play.privacy.update",
    entityType: "PlayProfile",
    entityId: principal.userId,
    metadata: { showOnLeaderboard: visible },
  });
}
