import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import {
  type ActivityRuleKey,
  DAILY_CAPS_SETTING,
  activityKey,
  maputoDayBounds,
  resolveDailyCaps,
} from "./activity-rules";
import { type XpResult, recordXp } from "./ledger";
import { afterXpChange } from "./service";

/**
 * The one entry point for CdM Pulse (and any other module) to award
 * automatic activity points. It writes to the CdM Play ledger, so there is a
 * single source of truth for points, levels, badges and leaderboards.
 *
 * Safeguards:
 * - the amount comes from the admin-configured scoring rule, never the caller;
 * - `activityKey` is unique in the ledger, so an activity pays out once;
 * - a per-rule daily cap is checked after the ledger has locked the
 *   employee's profile row, so parallel requests cannot both slip past it.
 */

export interface ActivityAward {
  userId: string;
  rule: ActivityRuleKey;
  /** Id of the thing being rewarded (post, idea, recognition, RSVP). */
  subjectId: string;
  description: string;
}

export type ActivityOutcome =
  | { awarded: true; points: number; entryId: string }
  | { awarded: false; reason: "rule_inactive" | "already_awarded" | "daily_cap" };

class DailyCapReached extends Error {
  constructor() {
    super("daily activity cap reached");
    this.name = "DailyCapReached";
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** The caps in force: administrator overrides merged over the defaults. */
export async function getDailyCaps(): Promise<Record<ActivityRuleKey, number>> {
  const saved = await db.setting.findUnique({ where: { key: DAILY_CAPS_SETTING } });
  return resolveDailyCaps(saved?.value);
}

/** Saves new daily caps (CdM Play administrators). */
export async function saveDailyCaps(
  principal: Principal,
  caps: Record<ActivityRuleKey, number>,
): Promise<void> {
  if (!can(principal, "play:manage")) throw new ForbiddenError("play:manage");
  const before = await getDailyCaps();
  await db.setting.upsert({
    where: { key: DAILY_CAPS_SETTING },
    update: { value: caps, updatedById: principal.userId },
    create: { key: DAILY_CAPS_SETTING, value: caps, updatedById: principal.userId },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "play.activity.caps.update",
    entityType: "Setting",
    entityId: DAILY_CAPS_SETTING,
    metadata: { before, after: caps },
  });
}

async function dailyCapFor(rule: ActivityRuleKey): Promise<number> {
  return (await getDailyCaps())[rule];
}

export async function awardActivityXp(input: ActivityAward): Promise<ActivityOutcome> {
  const scoring = await db.playScoringRule.findUnique({
    where: { key: input.rule },
    select: { xp: true, isActive: true },
  });
  if (!scoring || !scoring.isActive || scoring.xp <= 0) {
    return { awarded: false, reason: "rule_inactive" };
  }
  const cap = await dailyCapFor(input.rule);
  if (cap === 0) return { awarded: false, reason: "daily_cap" };

  const key = activityKey(input.rule, input.subjectId);
  const { start, end } = maputoDayBounds(new Date());
  let xp: XpResult;
  try {
    xp = await db.$transaction(async (tx) => {
      const result = await recordXp(tx, {
        userId: input.userId,
        points: scoring.xp,
        source: "ACTIVITY",
        description: input.description,
        activityKey: key,
      });
      // The profile row is locked now; today's count includes this entry.
      const today = await tx.playXpEntry.count({
        where: {
          userId: input.userId,
          source: "ACTIVITY",
          activityKey: { startsWith: `${input.rule}:` },
          createdAt: { gte: start, lt: end },
        },
      });
      if (today > cap) throw new DailyCapReached();
      return result;
    });
  } catch (error: unknown) {
    if (error instanceof DailyCapReached) return { awarded: false, reason: "daily_cap" };
    if (isUniqueViolation(error)) return { awarded: false, reason: "already_awarded" };
    throw error;
  }

  await writeAudit({
    action: "play.activity.awarded",
    entityType: "PlayXpEntry",
    entityId: xp.entryId,
    metadata: { targetUserId: input.userId, rule: input.rule, points: scoring.xp },
  });
  await afterXpChange(input.userId, xp);
  return { awarded: true, points: scoring.xp, entryId: xp.entryId };
}

/**
 * Takes back the points of an activity that no longer stands (the post was
 * deleted or removed by a moderator). The ledger is append-only, so this
 * writes one negative ADJUSTMENT that points at the original entry; its own
 * unique key makes the reversal happen at most once.
 */
export async function reverseActivityXp(
  rule: ActivityRuleKey,
  subjectId: string,
  description: string,
): Promise<boolean> {
  const key = activityKey(rule, subjectId);
  const original = await db.playXpEntry.findUnique({
    where: { activityKey: key },
    select: { id: true, userId: true, points: true },
  });
  if (!original || original.points <= 0) return false;
  let xp: XpResult;
  try {
    xp = await db.$transaction((tx) =>
      recordXp(tx, {
        userId: original.userId,
        points: -original.points,
        source: "ADJUSTMENT",
        description,
        correctsEntryId: original.id,
        activityKey: `${key}:reversed`,
      }),
    );
  } catch (error: unknown) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
  await writeAudit({
    action: "play.activity.reversed",
    entityType: "PlayXpEntry",
    entityId: xp.entryId,
    metadata: { targetUserId: original.userId, rule, correctsEntryId: original.id },
  });
  await afterXpChange(original.userId, xp);
  return true;
}

/**
 * Fire-and-forget variant for callers whose main action must never fail
 * because of points (e.g. publishing a post). Errors are logged.
 */
export async function tryAwardActivityXp(
  input: ActivityAward,
): Promise<ActivityOutcome | null> {
  try {
    return await awardActivityXp(input);
  } catch (error: unknown) {
    logger.error("play.activity.award_failed", error, { rule: input.rule });
    return null;
  }
}
