import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { translateAfterSave } from "@/modules/translations/service";
import { PlayError, validationFor } from "./kinds";
import { refreshAllLevels } from "./ledger";
import { validateLevelLadder } from "./levels";
import { notifyRankingPublished } from "./notify";
import { monthKeyRange } from "./ranking";
import type {
  BadgeInput,
  ChallengeInput,
  LevelInput,
  QuestionInput,
  ScoringRuleInput,
} from "./schemas";
import { runPlaySweep } from "./sweep";

/** Administration of CdM Play content. Every function checks play:manage. */

function requireManager(principal: Principal): void {
  if (!can(principal, "play:manage")) throw new ForbiddenError("play:manage");
}

async function audit(
  principal: Principal,
  action: string,
  entityType: string,
  entityId: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await writeAudit({ actorId: principal.userId, action, entityType, entityId, metadata });
}

// ───────────── Challenges ─────────────

async function freeSlug(title: string, ownId?: string): Promise<string> {
  const base = slugify(title) || "desafio";
  const taken = await db.playChallenge.findMany({
    where: { slug: { startsWith: base }, ...(ownId ? { id: { not: ownId } } : {}) },
    select: { slug: true },
  });
  return uniqueSlug(base, new Set(taken.map((row) => row.slug)));
}

export async function saveChallenge(
  principal: Principal,
  input: ChallengeInput,
): Promise<string> {
  requireManager(principal);
  const { challengeId, ...fields } = input;
  const validationMethod = validationFor(fields.type, fields.validationMethod);
  const data = {
    ...fields,
    validationMethod,
    passingScore: validationMethod === "QUIZ" ? (fields.passingScore ?? 70) : null,
    scope: fields.scope,
  };

  if (challengeId) {
    const existing = await db.playChallenge.findUnique({
      where: { id: challengeId },
      select: {
        id: true,
        validationMethod: true,
        _count: { select: { participations: true } },
      },
    });
    if (!existing) throw new PlayError("not_found");
    // Changing how participation is validated would invalidate existing results.
    if (
      existing._count.participations > 0 &&
      existing.validationMethod !== validationMethod
    ) {
      throw new PlayError("has_participations");
    }
    await db.playChallenge.update({ where: { id: challengeId }, data });
    await audit(principal, "play.challenge.update", "PlayChallenge", challengeId);
    translateAfterSave("playChallenge", challengeId);
    return challengeId;
  }

  const created = await db.playChallenge.create({
    data: { ...data, slug: await freeSlug(fields.title), createdById: principal.userId },
    select: { id: true },
  });
  await audit(principal, "play.challenge.create", "PlayChallenge", created.id);
  translateAfterSave("playChallenge", created.id);
  return created.id;
}

export async function setChallengePublication(
  principal: Principal,
  challengeId: string,
  publish: boolean,
): Promise<void> {
  requireManager(principal);
  const challenge = await db.playChallenge.findUnique({
    where: { id: challengeId },
    select: {
      validationMethod: true,
      publishedAt: true,
      _count: { select: { questions: true } },
    },
  });
  if (!challenge) throw new PlayError("not_found");
  if (
    publish &&
    challenge.validationMethod === "QUIZ" &&
    challenge._count.questions === 0
  ) {
    throw new PlayError("no_questions");
  }
  await db.playChallenge.update({
    where: { id: challengeId },
    data: publish
      ? { publication: "PUBLISHED", publishedAt: challenge.publishedAt ?? new Date() }
      : { publication: "DRAFT" },
  });
  await audit(
    principal,
    publish ? "play.challenge.publish" : "play.challenge.unpublish",
    "PlayChallenge",
    challengeId,
  );
  // Announces it straight away when it has already started.
  if (publish) await runPlaySweep();
}

export async function setChallengeClosed(
  principal: Principal,
  challengeId: string,
  closed: boolean,
): Promise<void> {
  requireManager(principal);
  await db.playChallenge.update({
    where: { id: challengeId },
    data: { closedAt: closed ? new Date() : null },
  });
  await audit(
    principal,
    closed ? "play.challenge.close" : "play.challenge.reopen",
    "PlayChallenge",
    challengeId,
  );
}

/** Only challenges nobody has taken part in can be deleted; others are closed. */
export async function deleteChallenge(
  principal: Principal,
  challengeId: string,
): Promise<void> {
  requireManager(principal);
  const challenge = await db.playChallenge.findUnique({
    where: { id: challengeId },
    select: {
      title: true,
      _count: { select: { participations: true, attempts: true, xpEntries: true } },
    },
  });
  if (!challenge) throw new PlayError("not_found");
  const used =
    challenge._count.participations +
    challenge._count.attempts +
    challenge._count.xpEntries;
  if (used > 0) throw new PlayError("has_participations");
  await db.playChallenge.delete({ where: { id: challengeId } });
  await audit(principal, "play.challenge.delete", "PlayChallenge", challengeId, {
    title: challenge.title,
  });
}

export async function saveQuestion(
  principal: Principal,
  input: QuestionInput,
): Promise<void> {
  requireManager(principal);
  const options = input.kind === "TRUE_FALSE" ? input.options.slice(0, 2) : input.options;
  const correctIndex = Math.min(input.correctIndex, options.length - 1);
  if (input.questionId) {
    await db.playQuizQuestion.update({
      where: { id: input.questionId, challengeId: input.challengeId },
      data: { prompt: input.prompt, kind: input.kind, options, correctIndex },
    });
  } else {
    const count = await db.playQuizQuestion.count({
      where: { challengeId: input.challengeId },
    });
    await db.playQuizQuestion.create({
      data: {
        challengeId: input.challengeId,
        prompt: input.prompt,
        kind: input.kind,
        options,
        correctIndex,
        displayOrder: count + 1,
      },
    });
  }
  await audit(principal, "play.quiz.question_save", "PlayChallenge", input.challengeId);
}

export async function deleteQuestion(
  principal: Principal,
  challengeId: string,
  questionId: string,
): Promise<void> {
  requireManager(principal);
  await db.playQuizQuestion.delete({ where: { id: questionId, challengeId } });
  await audit(principal, "play.quiz.question_delete", "PlayChallenge", challengeId, {
    questionId,
  });
}

// ───────────── Badges, levels and scoring rules ─────────────

export async function saveBadge(
  principal: Principal,
  input: BadgeInput,
): Promise<string> {
  requireManager(principal);
  const { badgeId, ...fields } = input;
  const data = {
    ...fields,
    criterion: fields.criterion as Prisma.PlayBadgeCreateInput["criterion"],
    categoryId: fields.categoryId,
  };
  if (badgeId) {
    await db.playBadge.update({ where: { id: badgeId }, data });
    await audit(principal, "play.badge.update", "PlayBadge", badgeId);
    translateAfterSave("playBadge", badgeId);
    return badgeId;
  }
  const base = slugify(fields.name) || "conquista";
  const taken = await db.playBadge.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const last = await db.playBadge.aggregate({ _max: { sortOrder: true } });
  const created = await db.playBadge.create({
    data: {
      ...data,
      slug: uniqueSlug(base, new Set(taken.map((row) => row.slug))),
      sortOrder: (last._max.sortOrder ?? 0) + 1,
    },
    select: { id: true },
  });
  await audit(principal, "play.badge.create", "PlayBadge", created.id);
  translateAfterSave("playBadge", created.id);
  return created.id;
}

/** Display order always follows the XP thresholds (two passes avoid unique clashes). */
async function renumberLevels(tx: Prisma.TransactionClient): Promise<void> {
  const ordered = await tx.playLevel.findMany({
    orderBy: { minimumXp: "asc" },
    select: { id: true },
  });
  for (const [index, level] of ordered.entries()) {
    await tx.playLevel.update({
      where: { id: level.id },
      data: { displayOrder: 10_000 + index },
    });
  }
  for (const [index, level] of ordered.entries()) {
    await tx.playLevel.update({
      where: { id: level.id },
      data: { displayOrder: index + 1 },
    });
  }
  await refreshAllLevels(tx);
}

export async function saveLevel(principal: Principal, input: LevelInput): Promise<void> {
  requireManager(principal);
  const { levelId, ...fields } = input;
  const levels = await db.playLevel.findMany();
  const next = levelId
    ? levels.map((level) => (level.id === levelId ? { ...level, ...fields } : level))
    : [...levels, { ...fields, displayOrder: 0 }];
  if (validateLevelLadder(next.map((level) => ({ ...level, displayOrder: 0 })))) {
    throw new PlayError("invalid_levels");
  }
  await db.$transaction(async (tx) => {
    const parked = { ...fields, displayOrder: 20_000 };
    if (levelId) await tx.playLevel.update({ where: { id: levelId }, data: parked });
    else await tx.playLevel.create({ data: parked });
    await renumberLevels(tx);
  });
  await audit(
    principal,
    levelId ? "play.level.update" : "play.level.create",
    "PlayLevel",
    levelId ?? "new",
    {
      name: fields.name,
      minimumXp: fields.minimumXp,
    },
  );
  if (levelId) translateAfterSave("playLevel", levelId);
}

export async function deleteLevel(principal: Principal, levelId: string): Promise<void> {
  requireManager(principal);
  const level = await db.playLevel.findUnique({ where: { id: levelId } });
  if (!level) throw new PlayError("not_found");
  if (level.minimumXp === 0) throw new PlayError("base_level");
  await db.$transaction(async (tx) => {
    await tx.playLevel.delete({ where: { id: levelId } });
    await renumberLevels(tx);
  });
  await audit(principal, "play.level.delete", "PlayLevel", levelId, { name: level.name });
}

export async function saveScoringRule(
  principal: Principal,
  input: ScoringRuleInput,
): Promise<void> {
  requireManager(principal);
  const { ruleId, ...fields } = input;
  if (ruleId) {
    const before = await db.playScoringRule.findUnique({
      where: { id: ruleId },
      select: { xp: true },
    });
    await db.playScoringRule.update({
      where: { id: ruleId },
      data: { ...fields, updatedById: principal.userId },
    });
    await audit(principal, "play.rule.update", "PlayScoringRule", ruleId, {
      from: before?.xp,
      to: fields.xp,
    });
    return;
  }
  const last = await db.playScoringRule.aggregate({ _max: { sortOrder: true } });
  const created = await db.playScoringRule.create({
    data: {
      ...fields,
      key: `${slugify(fields.name).slice(0, 40) || "regra"}-${Date.now().toString(36)}`,
      sortOrder: (last._max.sortOrder ?? 0) + 1,
      updatedById: principal.userId,
    },
    select: { id: true },
  });
  await audit(principal, "play.rule.create", "PlayScoringRule", created.id, {
    xp: fields.xp,
  });
}

// ───────────── Monthly ranking ─────────────

/** Publishes a finished month's ranking once: everyone is notified a single time. */
export async function publishMonthlyRanking(
  principal: Principal,
  period: string,
  monthLabel: string,
): Promise<void> {
  requireManager(principal);
  const range = monthKeyRange(period);
  if (!range?.to || range.to > new Date()) throw new PlayError("not_active");
  try {
    await db.playRankingPublication.create({
      data: { period, publishedById: principal.userId },
    });
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new PlayError("already_published");
    }
    throw error;
  }
  await audit(principal, "play.ranking.publish", "PlayRankingPublication", period);
  await notifyRankingPublished(monthLabel, principal.userId);
}
