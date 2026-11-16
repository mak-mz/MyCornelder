import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PlayXpSource } from "@/generated/prisma/enums";
import { levelProgress } from "./levels";

/**
 * The only writer of the XP ledger. Every call runs inside the caller's
 * transaction so the entry and the cached balance commit together.
 */
export type Tx = Prisma.TransactionClient;

export interface XpEntryInput {
  userId: string;
  points: number;
  source: PlayXpSource;
  description: string;
  participationId?: string | null;
  challengeId?: string | null;
  awardedById?: string | null;
  correctsEntryId?: string | null;
  /** Unique per activity (e.g. "pulse.post:<id>"); a repeat raises P2002. */
  activityKey?: string | null;
}

export interface XpResult {
  entryId: string;
  before: number;
  after: number;
  /** Set when the entry moved the employee to a higher level. */
  newLevel: { name: string; displayOrder: number } | null;
}

/** Creates the profile if needed and locks it, serialising balance updates. */
async function lockProfile(tx: Tx, userId: string): Promise<number> {
  await tx.$executeRaw`
    INSERT INTO "gamification_profiles" ("userId", "updatedAt")
    VALUES (${userId}, CURRENT_TIMESTAMP)
    ON CONFLICT ("userId") DO NOTHING`;
  const rows = await tx.$queryRaw<{ totalXp: number }[]>`
    SELECT "totalXp" FROM "gamification_profiles"
    WHERE "userId" = ${userId} FOR UPDATE`;
  return rows[0]?.totalXp ?? 0;
}

/** Recomputes the cached balance from the ledger (the source of truth). */
async function recompute(tx: Tx, userId: string): Promise<number> {
  const sum = await tx.playXpEntry.aggregate({
    where: { userId },
    _sum: { points: true },
  });
  return sum._sum.points ?? 0;
}

export async function recordXp(tx: Tx, input: XpEntryInput): Promise<XpResult> {
  const before = await lockProfile(tx, input.userId);
  const profile = await tx.employeeProfile.findUnique({
    where: { userId: input.userId },
    select: { departmentId: true },
  });
  const entry = await tx.playXpEntry.create({
    data: {
      userId: input.userId,
      points: input.points,
      source: input.source,
      description: input.description,
      participationId: input.participationId ?? null,
      challengeId: input.challengeId ?? null,
      awardedById: input.awardedById ?? null,
      correctsEntryId: input.correctsEntryId ?? null,
      activityKey: input.activityKey ?? null,
      departmentId: profile?.departmentId ?? null,
    },
    select: { id: true },
  });
  const after = await recompute(tx, input.userId);
  const levels = await tx.playLevel.findMany({
    select: { name: true, minimumXp: true, displayOrder: true, icon: true },
  });
  const beforeLevel = levelProgress(before, levels).current;
  const afterLevel = levelProgress(after, levels).current;
  await tx.playProfile.update({
    where: { userId: input.userId },
    data: { totalXp: after, currentLevelOrder: afterLevel.displayOrder },
  });
  const newLevel =
    afterLevel.displayOrder > beforeLevel.displayOrder
      ? { name: afterLevel.name, displayOrder: afterLevel.displayOrder }
      : null;
  return { entryId: entry.id, before, after, newLevel };
}

/** Re-derives every cached level after an administrator changes the ladder. */
export async function refreshAllLevels(tx: Tx): Promise<void> {
  const levels = await tx.playLevel.findMany({
    select: { name: true, minimumXp: true, displayOrder: true, icon: true },
  });
  const profiles = await tx.playProfile.findMany({
    select: { userId: true, totalXp: true, currentLevelOrder: true },
  });
  for (const profile of profiles) {
    const order = levelProgress(profile.totalXp, levels).current.displayOrder;
    if (order !== profile.currentLevelOrder) {
      await tx.playProfile.update({
        where: { userId: profile.userId },
        data: { currentLevelOrder: order },
      });
    }
  }
}
