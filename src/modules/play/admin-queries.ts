import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import { profilePhotoUrl } from "@/lib/photos";
import { challengeState, effectiveXp } from "./challenge-state";
import { levelProgress } from "./levels";
import { maputoMonthKey, recentMonthKeys } from "./ranking";

/** Read models for the CdM Play administration (play:manage / play:validate). */

const TREND_MONTHS = 6;

export async function adminDashboard(now = new Date()) {
  const sinceKey = recentMonthKeys(now, TREND_MONTHS)[0] ?? maputoMonthKey(now);
  const since = new Date(`${sinceKey}-01T00:00:00+02:00`);
  const activeWhere: Prisma.PlayChallengeWhereInput = {
    publication: "PUBLISHED",
    startsAt: { lte: now },
    closedAt: null,
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  };
  const [
    participants,
    activeChallenges,
    finishedChallenges,
    completions,
    pending,
    xpSum,
    popular,
    byDepartment,
    trendEntries,
    trendCompletions,
  ] = await Promise.all([
    db.playParticipation.groupBy({ by: ["userId"], _count: { _all: true } }),
    db.playChallenge.count({ where: activeWhere }),
    db.playChallenge.count({
      where: {
        publication: "PUBLISHED",
        OR: [{ closedAt: { lte: now } }, { endsAt: { lte: now } }],
      },
    }),
    db.playParticipation.count({ where: { status: "APPROVED" } }),
    db.playParticipation.count({ where: { status: "PENDING" } }),
    db.playXpEntry.aggregate({ _sum: { points: true } }),
    db.playParticipation.groupBy({
      by: ["challengeId"],
      where: { status: { in: ["PENDING", "APPROVED"] } },
      _count: { _all: true },
      orderBy: { _count: { challengeId: "desc" } },
      take: 5,
    }),
    db.playParticipation.groupBy({
      by: ["departmentId"],
      where: { status: "APPROVED" },
      _count: { _all: true },
    }),
    db.playXpEntry.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, points: true, userId: true },
    }),
    db.playParticipation.findMany({
      where: { status: "APPROVED", completedAt: { gte: since } },
      select: { completedAt: true },
    }),
  ]);

  const [challengeTitles, departments] = await Promise.all([
    db.playChallenge.findMany({
      where: { id: { in: popular.map((row) => row.challengeId) } },
      select: { id: true, title: true, slug: true },
    }),
    db.department.findMany({
      where: {
        id: {
          in: byDepartment.flatMap((row) => (row.departmentId ? [row.departmentId] : [])),
        },
      },
      select: { id: true, name: true },
    }),
  ]);
  const titles = new Map(challengeTitles.map((row) => [row.id, row]));
  const departmentNames = new Map(departments.map((row) => [row.id, row.name]));

  const months = recentMonthKeys(now, TREND_MONTHS);
  const trend = months.map((month) => {
    const entries = trendEntries.filter((row) => maputoMonthKey(row.createdAt) === month);
    return {
      month,
      xp: entries.reduce((sum, row) => sum + row.points, 0),
      activeEmployees: new Set(entries.map((row) => row.userId)).size,
      completions: trendCompletions.filter(
        (row) => row.completedAt && maputoMonthKey(row.completedAt) === month,
      ).length,
    };
  });

  return {
    participants: participants.length,
    activeChallenges,
    finishedChallenges,
    completions,
    pending,
    totalXp: xpSum._sum.points ?? 0,
    popular: popular.map((row) => ({
      challengeId: row.challengeId,
      title: titles.get(row.challengeId)?.title ?? "—",
      participants: row._count._all,
    })),
    byDepartment: byDepartment
      .map((row) => ({
        name: row.departmentId ? (departmentNames.get(row.departmentId) ?? "—") : null,
        completions: row._count._all,
      }))
      .sort((a, b) => b.completions - a.completions),
    trend,
  };
}

// ───────────── Challenges ─────────────

export async function listAdminChallenges(now = new Date()) {
  const rows = await db.playChallenge.findMany({
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      type: true,
      scope: true,
      validationMethod: true,
      publication: true,
      startsAt: true,
      endsAt: true,
      closedAt: true,
      isFeatured: true,
      xpReward: true,
      scoringRule: { select: { xp: true, isActive: true } },
      category: { select: { name: true } },
      _count: { select: { questions: true } },
      participations: { select: { status: true } },
    },
  });
  return rows.map((row) => ({
    ...row,
    xp: effectiveXp(row),
    state: challengeState(row, now),
    pending: row.participations.filter((item) => item.status === "PENDING").length,
    approved: row.participations.filter((item) => item.status === "APPROVED").length,
  }));
}

export async function getAdminChallenge(id: string) {
  const row = await db.playChallenge.findUnique({
    where: { id },
    include: {
      questions: { orderBy: { displayOrder: "asc" } },
      coverMedia: { select: { id: true, kind: true } },
      _count: { select: { participations: true } },
    },
  });
  if (!row) return null;
  return {
    ...row,
    coverUrl: row.coverMediaId ? mediaUrl(row.coverMediaId) : null,
    questions: row.questions.map((question) => ({
      ...question,
      options: Array.isArray(question.options) ? question.options.map(String) : [],
    })),
  };
}

// ───────────── Submissions ─────────────

const submissionSelect = {
  id: true,
  status: true,
  note: true,
  reviewNote: true,
  createdAt: true,
  validatedAt: true,
  evidenceMediaId: true,
  userId: true,
  user: {
    select: {
      email: true,
      profile: {
        select: {
          displayName: true,
          photoKey: true,
          department: { select: { name: true } },
        },
      },
    },
  },
  validatedBy: { select: { email: true, profile: { select: { displayName: true } } } },
  challenge: {
    select: {
      title: true,
      slug: true,
      xpReward: true,
      scoringRule: { select: { xp: true, isActive: true } },
    },
  },
} satisfies Prisma.PlayParticipationSelect;

type SubmissionRow = Prisma.PlayParticipationGetPayload<{
  select: typeof submissionSelect;
}>;

function toSubmission(row: SubmissionRow) {
  return {
    id: row.id,
    status: row.status,
    note: row.note,
    reviewNote: row.reviewNote,
    createdAt: row.createdAt,
    validatedAt: row.validatedAt,
    evidenceUrl: row.evidenceMediaId ? mediaUrl(row.evidenceMediaId) : null,
    userId: row.userId,
    employee: row.user.profile?.displayName ?? row.user.email,
    photoUrl: profilePhotoUrl(row.userId, row.user.profile?.photoKey),
    department: row.user.profile?.department?.name ?? null,
    validator: row.validatedBy
      ? (row.validatedBy.profile?.displayName ?? row.validatedBy.email)
      : null,
    challenge: {
      title: row.challenge.title,
      slug: row.challenge.slug,
      xp: effectiveXp(row.challenge),
    },
  };
}

export type SubmissionView = ReturnType<typeof toSubmission>;

export async function listPendingSubmissions(): Promise<SubmissionView[]> {
  const rows = await db.playParticipation.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: submissionSelect,
    take: 100,
  });
  return rows.map(toSubmission);
}

export async function listReviewedSubmissions(take = 20): Promise<SubmissionView[]> {
  const rows = await db.playParticipation.findMany({
    where: { status: { in: ["APPROVED", "REJECTED"] }, validatedById: { not: null } },
    orderBy: { validatedAt: "desc" },
    select: submissionSelect,
    take,
  });
  return rows.map(toSubmission);
}

// ───────────── Employees ─────────────

export async function listPlayEmployees(
  search: string,
  page: PageRequest,
): Promise<
  Paginated<{
    userId: string;
    displayName: string;
    department: string | null;
    photoUrl: string | null;
    totalXp: number;
    completions: number;
    badges: number;
  }>
> {
  const term = search.trim();
  const where: Prisma.UserWhereInput = {
    status: "ACTIVE",
    deletedAt: null,
    ...(term
      ? {
          OR: [
            { email: { contains: term, mode: "insensitive" } },
            { profile: { displayName: { contains: term, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ profile: { displayName: "asc" } }, { email: "asc" }],
      skip: page.skip,
      take: page.take,
      select: {
        id: true,
        email: true,
        playProfile: { select: { totalXp: true } },
        profile: {
          select: {
            displayName: true,
            photoKey: true,
            department: { select: { name: true } },
          },
        },
        _count: {
          select: {
            playBadges: true,
            playParticipations: { where: { status: "APPROVED" } },
          },
        },
      },
    }),
    db.user.count({ where }),
  ]);
  return {
    items: users.map((user) => ({
      userId: user.id,
      displayName: user.profile?.displayName ?? user.email,
      department: user.profile?.department?.name ?? null,
      photoUrl: profilePhotoUrl(user.id, user.profile?.photoKey),
      totalXp: user.playProfile?.totalXp ?? 0,
      completions: user._count.playParticipations,
      badges: user._count.playBadges,
    })),
    meta: buildPageMeta(page, total),
  };
}

export async function getEmployeeBadges(userId: string) {
  const [earned, all] = await Promise.all([
    db.playUserBadge.findMany({
      where: { userId },
      orderBy: { awardedAt: "desc" },
      select: {
        awardedAt: true,
        badge: { select: { id: true, name: true, icon: true } },
        awardedById: true,
      },
    }),
    db.playBadge.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const held = new Set(earned.map((row) => row.badge.id));
  return { earned, grantable: all.filter((badge) => !held.has(badge.id)) };
}

// ───────────── Points ─────────────

export const TRANSACTION_SOURCES = [
  "CHALLENGE",
  "BONUS",
  "ADJUSTMENT",
  "ACTIVITY",
] as const;

export async function listAllTransactions(
  filters: { source?: string; userId?: string },
  page: PageRequest,
) {
  const where: Prisma.PlayXpEntryWhereInput = {
    ...(filters.source &&
    (TRANSACTION_SOURCES as readonly string[]).includes(filters.source)
      ? { source: filters.source as (typeof TRANSACTION_SOURCES)[number] }
      : {}),
    ...(filters.userId ? { userId: filters.userId } : {}),
  };
  const [rows, total] = await Promise.all([
    db.playXpEntry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
      select: {
        id: true,
        points: true,
        source: true,
        description: true,
        createdAt: true,
        correctsEntryId: true,
        userId: true,
        user: { select: { email: true, profile: { select: { displayName: true } } } },
        awardedBy: {
          select: { email: true, profile: { select: { displayName: true } } },
        },
        challenge: { select: { title: true } },
        _count: { select: { corrections: true } },
      },
    }),
    db.playXpEntry.count({ where }),
  ]);
  return {
    items: rows.map((row) => ({
      id: row.id,
      points: row.points,
      source: row.source,
      description: row.description,
      createdAt: row.createdAt,
      correctsEntryId: row.correctsEntryId,
      corrections: row._count.corrections,
      userId: row.userId,
      employee: row.user.profile?.displayName ?? row.user.email,
      awardedBy: row.awardedBy
        ? (row.awardedBy.profile?.displayName ?? row.awardedBy.email)
        : null,
      challenge: row.challenge?.title ?? null,
    })),
    meta: buildPageMeta(page, total),
  };
}

export async function getEmployeeHeader(userId: string) {
  const [user, levels] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        playProfile: true,
        profile: {
          select: {
            displayName: true,
            photoKey: true,
            department: { select: { name: true } },
          },
        },
      },
    }),
    db.playLevel.findMany({ orderBy: { minimumXp: "asc" } }),
  ]);
  if (!user) return null;
  const totalXp = user.playProfile?.totalXp ?? 0;
  return {
    userId: user.id,
    displayName: user.profile?.displayName ?? user.email,
    department: user.profile?.department?.name ?? null,
    photoUrl: profilePhotoUrl(user.id, user.profile?.photoKey),
    totalXp,
    level: levelProgress(totalXp, levels),
    showOnLeaderboard: user.playProfile?.showOnLeaderboard ?? true,
  };
}

export async function listBadgesAdmin() {
  return db.playBadge.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      category: { select: { name: true } },
      _count: { select: { awards: true } },
    },
  });
}

export async function listRankingPublications() {
  return db.playRankingPublication.findMany({ orderBy: { period: "desc" }, take: 12 });
}
