import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { userIdsWithPermission } from "@/modules/notifications/service";
import { DEADLINE_REMINDER_HOURS, effectiveXp } from "./challenge-state";
import { notifyChallengeAnnounced, notifyDeadline } from "./notify";

/**
 * Time-based notifications, sent lazily (ADR-007): whenever CdM Play is
 * opened, challenges that have started are announced and deadlines within 48
 * hours are reminded. Each notice is claimed with a conditional update first,
 * so concurrent requests never send it twice.
 */
export async function runPlaySweep(now = new Date()): Promise<void> {
  try {
    await announceStartedChallenges(now);
    await remindDeadlines(now);
  } catch (error: unknown) {
    logger.error("play.sweep_failed", error);
  }
}

const OPEN = (now: Date) => ({
  publication: "PUBLISHED" as const,
  closedAt: null,
  startsAt: { lte: now },
});

async function announceStartedChallenges(now: Date): Promise<void> {
  const due = await db.playChallenge.findMany({
    where: {
      ...OPEN(now),
      announcedAt: null,
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select: {
      id: true,
      title: true,
      slug: true,
      xpReward: true,
      createdById: true,
      scoringRule: { select: { xp: true, isActive: true } },
    },
    take: 20,
  });
  for (const challenge of due) {
    const claimed = await db.playChallenge.updateMany({
      where: { id: challenge.id, announcedAt: null },
      data: { announcedAt: now },
    });
    if (claimed.count !== 1) continue;
    await notifyChallengeAnnounced(
      { title: challenge.title, slug: challenge.slug, xp: effectiveXp(challenge) },
      challenge.createdById,
    );
  }
}

async function remindDeadlines(now: Date): Promise<void> {
  const horizon = new Date(now.getTime() + DEADLINE_REMINDER_HOURS * 3_600_000);
  const due = await db.playChallenge.findMany({
    where: { ...OPEN(now), reminderSentAt: null, endsAt: { gt: now, lte: horizon } },
    select: { id: true, title: true, slug: true, endsAt: true },
    take: 20,
  });
  for (const challenge of due) {
    const claimed = await db.playChallenge.updateMany({
      where: { id: challenge.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (claimed.count !== 1 || !challenge.endsAt) continue;
    // Only people who have not taken part yet are reminded.
    const [audience, participants] = await Promise.all([
      userIdsWithPermission("play:participate"),
      db.playParticipation.findMany({
        where: { challengeId: challenge.id, status: { in: ["PENDING", "APPROVED"] } },
        select: { userId: true },
      }),
    ]);
    const done = new Set(participants.map((row) => row.userId));
    await notifyDeadline(
      audience.filter((id) => !done.has(id)),
      { title: challenge.title, slug: challenge.slug, endsAt: challenge.endsAt },
    );
  }
}
