import "server-only";
import { getTranslations } from "next-intl/server";
import { formatDateTime } from "@/lib/format";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";

/**
 * CdM Play notifications through the shared in-app system (type PLAY, so
 * people can switch them off in their preferences). Text is stored in
 * Portuguese, the intranet's primary language, like other notifications.
 */
async function texts() {
  return getTranslations({ locale: "pt", namespace: "play.notify" });
}

const challengeHref = (slug: string) => `/play/challenges/${encodeURIComponent(slug)}`;

export async function notifyChallengeAnnounced(
  challenge: { title: string; slug: string; xp: number },
  actorId?: string | null,
): Promise<void> {
  const t = await texts();
  const recipients = await userIdsWithPermission("play:view");
  await notifyUsers(
    recipients,
    {
      type: "PLAY",
      title: t("newChallenge", { title: challenge.title }),
      body: t("newChallengeBody", { xp: challenge.xp }),
      href: challengeHref(challenge.slug),
    },
    actorId,
  );
}

export async function notifyDeadline(
  userIds: readonly string[],
  challenge: { title: string; slug: string; endsAt: Date },
): Promise<void> {
  const t = await texts();
  await notifyUsers(userIds, {
    type: "PLAY",
    title: t("deadline", { title: challenge.title }),
    body: t("deadlineBody", { date: formatDateTime(challenge.endsAt, "pt") }),
    href: challengeHref(challenge.slug),
  });
}

export async function notifyNewSubmission(
  challenge: { title: string },
  actorId: string,
): Promise<void> {
  const t = await texts();
  const validators = await userIdsWithPermission("play:validate");
  await notifyUsers(
    validators,
    {
      type: "PLAY",
      title: t("submission", { title: challenge.title }),
      href: "/play/admin/submissions",
    },
    actorId,
  );
}

export async function notifyReviewed(
  userId: string,
  challenge: { title: string; slug: string },
  decision: "APPROVED" | "REJECTED",
  details: { xp: number; reason: string | null },
  actorId: string,
): Promise<void> {
  const t = await texts();
  await notifyUsers(
    [userId],
    decision === "APPROVED"
      ? {
          type: "PLAY",
          title: t("approved", { title: challenge.title }),
          body: t("approvedBody", { xp: details.xp }),
          href: challengeHref(challenge.slug),
        }
      : {
          type: "PLAY",
          title: t("rejected", { title: challenge.title }),
          body: details.reason ?? undefined,
          href: challengeHref(challenge.slug),
        },
    actorId,
  );
}

export async function notifyXp(
  userId: string,
  points: number,
  reason: string,
  actorId?: string | null,
): Promise<void> {
  const t = await texts();
  await notifyUsers(
    [userId],
    {
      type: "PLAY",
      title:
        points > 0 ? t("xpAwarded", { xp: points }) : t("xpCorrected", { xp: points }),
      body: reason,
      href: "/play/progress",
    },
    actorId,
  );
}

export async function notifyBadges(
  userId: string,
  names: readonly string[],
): Promise<void> {
  if (names.length === 0) return;
  const t = await texts();
  for (const name of names) {
    await notifyUsers([userId], {
      type: "PLAY",
      title: t("badge", { name }),
      href: "/play/achievements",
    });
  }
}

export async function notifyLevel(userId: string, levelName: string): Promise<void> {
  const t = await texts();
  await notifyUsers([userId], {
    type: "PLAY",
    title: t("level", { name: levelName }),
    href: "/play/progress",
  });
}

export async function notifyRankingPublished(
  monthLabel: string,
  actorId: string,
): Promise<void> {
  const t = await texts();
  const recipients = await userIdsWithPermission("play:view");
  await notifyUsers(
    recipients,
    {
      type: "PLAY",
      title: t("ranking", { month: monthLabel }),
      href: "/play/leaderboard?period=previous",
    },
    actorId,
  );
}
