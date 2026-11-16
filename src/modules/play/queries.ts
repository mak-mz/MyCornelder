import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { XpSource } from "./kinds";
import { mediaUrl } from "@/lib/media";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import { profilePhotoUrl } from "@/lib/photos";
import { localize, localizeOne, nestedRelation } from "@/modules/translations/service";
import {
  type ChallengeState,
  challengeState,
  effectiveXp,
  participationBlock,
} from "./challenge-state";
import { type HeldBadge, featuredBadges } from "./badges";
import { levelProgress } from "./levels";
import { type PublicQuizQuestion, toPublicQuestions } from "./quiz";
import { type RankingPeriod, periodRange, rankRows } from "./ranking";

/** Read models for the employee-facing CdM Play pages. */

// ───────────── Shared lookups ─────────────

export async function listLevels() {
  const levels = await db.playLevel.findMany({ orderBy: { minimumXp: "asc" } });
  return localize("playLevel", levels);
}

export async function listCategories(activeOnly = true) {
  const categories = await db.playCategory.findMany({
    where: activeOnly ? { isActive: true } : {},
    orderBy: { sortOrder: "asc" },
  });
  return localize("playCategory", categories);
}

export async function listScoringRules(activeOnly = true) {
  return db.playScoringRule.findMany({
    where: activeOnly ? { isActive: true } : {},
    orderBy: { sortOrder: "asc" },
  });
}

function rangeWhere(period: RankingPeriod, now: Date): Prisma.PlayXpEntryWhereInput {
  const range = periodRange(period, now);
  if (!range.from || !range.to) return {};
  return { createdAt: { gte: range.from, lt: range.to } };
}

// ───────────── Profile and progress ─────────────

export interface PlayProfileSummary {
  userId: string;
  displayName: string;
  photoUrl: string | null;
  department: string | null;
  totalXp: number;
  monthXp: number;
  level: ReturnType<typeof levelProgress<Awaited<ReturnType<typeof listLevels>>[number]>>;
  /** All-time position among employees with XP, or null without XP. */
  position: number | null;
  completedChallenges: number;
  badges: number;
  showOnLeaderboard: boolean;
}

/** Total XP per user for a period (verified ledger entries only). */
async function xpTotals(where: Prisma.PlayXpEntryWhereInput) {
  const rows = await db.playXpEntry.groupBy({
    by: ["userId"],
    where: { ...where, user: { status: "ACTIVE", deletedAt: null } },
    _sum: { points: true },
  });
  return rows.map((row) => ({ id: row.userId, xp: row._sum.points ?? 0 }));
}

export async function getProfileSummary(
  userId: string,
  now = new Date(),
): Promise<PlayProfileSummary | null> {
  const [user, levels, profile, monthSum, completed, badges, totals] = await Promise.all([
    db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        profile: {
          select: {
            displayName: true,
            photoKey: true,
            department: { select: { name: true } },
          },
        },
      },
    }),
    listLevels(),
    db.playProfile.findUnique({ where: { userId } }),
    db.playXpEntry.aggregate({
      where: { userId, ...rangeWhere("month", now) },
      _sum: { points: true },
    }),
    db.playParticipation.count({ where: { userId, status: "APPROVED" } }),
    db.playUserBadge.count({ where: { userId } }),
    xpTotals({}),
  ]);
  if (!user) return null;
  const totalXp = profile?.totalXp ?? 0;
  const position = rankRows(totals).find((row) => row.id === userId)?.position ?? null;
  return {
    userId,
    displayName: user.profile?.displayName ?? user.email,
    photoUrl: profilePhotoUrl(userId, user.profile?.photoKey),
    department: user.profile?.department?.name ?? null,
    totalXp,
    monthXp: monthSum._sum.points ?? 0,
    level: levelProgress(totalXp, levels),
    position,
    completedChallenges: completed,
    badges,
    showOnLeaderboard: profile?.showOnLeaderboard ?? true,
  };
}

export interface XpEntryView {
  id: string;
  points: number;
  source: XpSource;
  description: string;
  createdAt: Date;
  challenge: { title: string; slug: string } | null;
  awardedBy: string | null;
  correctsEntryId: string | null;
}

const entrySelect = {
  id: true,
  points: true,
  source: true,
  description: true,
  createdAt: true,
  correctsEntryId: true,
  challenge: { select: { title: true, slug: true } },
  awardedBy: { select: { email: true, profile: { select: { displayName: true } } } },
} satisfies Prisma.PlayXpEntrySelect;

type EntryRow = Prisma.PlayXpEntryGetPayload<{ select: typeof entrySelect }>;

function toEntryView(row: EntryRow): XpEntryView {
  return {
    id: row.id,
    points: row.points,
    source: row.source,
    description: row.description,
    createdAt: row.createdAt,
    challenge: row.challenge,
    awardedBy: row.awardedBy
      ? (row.awardedBy.profile?.displayName ?? row.awardedBy.email)
      : null,
    correctsEntryId: row.correctsEntryId,
  };
}

export async function listXpEntries(
  userId: string,
  page: PageRequest,
): Promise<Paginated<XpEntryView>> {
  const where = { userId };
  const [rows, total] = await Promise.all([
    db.playXpEntry.findMany({
      where,
      select: entrySelect,
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.playXpEntry.count({ where }),
  ]);
  return { items: rows.map(toEntryView), meta: buildPageMeta(page, total) };
}

export async function recentXpEntries(userId: string, take = 5): Promise<XpEntryView[]> {
  const rows = await db.playXpEntry.findMany({
    where: { userId },
    select: entrySelect,
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map(toEntryView);
}

export type ActivityItem =
  | { kind: "xp"; at: Date; points: number; label: string; source: XpEntryView["source"] }
  | { kind: "badge"; at: Date; label: string; icon: string }
  | { kind: "submitted"; at: Date; label: string; slug: string }
  | { kind: "approved"; at: Date; label: string; slug: string }
  | { kind: "rejected"; at: Date; label: string; slug: string };

/** Chronological feed: XP, badges and participation confirmations. */
export async function activityFeed(userId: string, take = 10): Promise<ActivityItem[]> {
  const [entries, badges, participations] = await Promise.all([
    recentXpEntries(userId, take),
    db.playUserBadge.findMany({
      where: { userId },
      orderBy: { awardedAt: "desc" },
      take,
      select: {
        awardedAt: true,
        badge: { select: { id: true, name: true, description: true, icon: true } },
      },
    }),
    db.playParticipation.findMany({
      where: { userId, challenge: { validationMethod: "APPROVAL" } },
      orderBy: { updatedAt: "desc" },
      take,
      select: {
        status: true,
        createdAt: true,
        validatedAt: true,
        challenge: { select: { title: true, slug: true } },
      },
    }),
  ]);
  const localizedBadges = await localize(
    "playBadge",
    badges.map((row) => row.badge),
  );
  const items: ActivityItem[] = [
    ...entries.map((entry) => ({
      kind: "xp" as const,
      at: entry.createdAt,
      points: entry.points,
      label: entry.challenge?.title ?? entry.description,
      source: entry.source,
    })),
    ...badges.map((row, index) => ({
      kind: "badge" as const,
      at: row.awardedAt,
      label: localizedBadges[index]?.name ?? row.badge.name,
      icon: row.badge.icon,
    })),
    ...participations.map((row) => {
      const at = row.validatedAt ?? row.createdAt;
      const base = { at, label: row.challenge.title, slug: row.challenge.slug };
      if (row.status === "APPROVED") return { kind: "approved" as const, ...base };
      if (row.status === "REJECTED") return { kind: "rejected" as const, ...base };
      return { kind: "submitted" as const, ...base, at: row.createdAt };
    }),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, take);
}

export async function listOwnParticipations(userId: string) {
  const rows = await db.playParticipation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      status: true,
      createdAt: true,
      validatedAt: true,
      reviewNote: true,
      challenge: {
        select: {
          id: true,
          title: true,
          slug: true,
          validationMethod: true,
          category: { select: { id: true, name: true } },
        },
      },
    },
  });
  return rows.map((row) => ({
    ...row,
    // Automatic quiz results carry no reviewer note.
    reviewNote: row.challenge.validationMethod === "QUIZ" ? null : row.reviewNote,
  }));
}

// ───────────── Challenges ─────────────

const challengeCardSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  type: true,
  scope: true,
  validationMethod: true,
  xpReward: true,
  startsAt: true,
  endsAt: true,
  closedAt: true,
  publication: true,
  maxParticipants: true,
  isFeatured: true,
  coverMediaId: true,
  scoringRule: { select: { xp: true, isActive: true } },
  category: { select: { id: true, name: true, slug: true, icon: true } },
  _count: {
    select: { participations: { where: { status: { in: ["PENDING", "APPROVED"] } } } },
  },
} satisfies Prisma.PlayChallengeSelect;

type ChallengeCardRow = Prisma.PlayChallengeGetPayload<{
  select: typeof challengeCardSelect;
}>;

export interface ChallengeCard {
  id: string;
  slug: string;
  title: string;
  description: string;
  type: ChallengeCardRow["type"];
  scope: ChallengeCardRow["scope"];
  validationMethod: ChallengeCardRow["validationMethod"];
  xp: number;
  startsAt: Date;
  endsAt: Date | null;
  state: ChallengeState;
  isFeatured: boolean;
  coverUrl: string | null;
  category: { id: string; name: string; slug: string; icon: string };
  participants: number;
  maxParticipants: number | null;
  ownStatus: "PENDING" | "APPROVED" | "REJECTED" | null;
}

async function toCards(
  rows: readonly ChallengeCardRow[],
  userId: string,
  now: Date,
): Promise<ChallengeCard[]> {
  const localized = await localize("playChallenge", rows, [
    nestedRelation<ChallengeCardRow, "category">("playCategory", "category"),
  ]);
  const own = await db.playParticipation.findMany({
    where: { userId, challengeId: { in: rows.map((row) => row.id) } },
    select: { challengeId: true, status: true },
  });
  const ownByChallenge = new Map(own.map((row) => [row.challengeId, row.status]));
  return localized.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    type: row.type,
    scope: row.scope,
    validationMethod: row.validationMethod,
    xp: effectiveXp(row),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    state: challengeState(row, now),
    isFeatured: row.isFeatured,
    coverUrl: row.coverMediaId ? mediaUrl(row.coverMediaId) : null,
    category: row.category,
    participants: row._count.participations,
    maxParticipants: row.maxParticipants,
    ownStatus: ownByChallenge.get(row.id) ?? null,
  }));
}

export const CHALLENGE_FILTERS = ["active", "upcoming", "finished", "mine"] as const;
export type ChallengeFilter = (typeof CHALLENGE_FILTERS)[number];

export function isChallengeFilter(value: unknown): value is ChallengeFilter {
  return (
    typeof value === "string" && (CHALLENGE_FILTERS as readonly string[]).includes(value)
  );
}

function filterWhere(
  filter: ChallengeFilter,
  userId: string,
  now: Date,
): Prisma.PlayChallengeWhereInput {
  switch (filter) {
    case "upcoming":
      return { startsAt: { gt: now }, closedAt: null };
    case "finished":
      return { OR: [{ closedAt: { lte: now } }, { endsAt: { lte: now } }] };
    case "mine":
      return { participations: { some: { userId } } };
    case "active":
    default:
      return {
        startsAt: { lte: now },
        closedAt: null,
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      };
  }
}

export async function listChallenges(
  userId: string,
  options: { filter: ChallengeFilter; categoryId?: string; page: PageRequest },
  now = new Date(),
): Promise<Paginated<ChallengeCard>> {
  const where: Prisma.PlayChallengeWhereInput = {
    publication: "PUBLISHED",
    ...(options.categoryId ? { categoryId: options.categoryId } : {}),
    ...filterWhere(options.filter, userId, now),
  };
  const [rows, total] = await Promise.all([
    db.playChallenge.findMany({
      where,
      select: challengeCardSelect,
      orderBy:
        options.filter === "upcoming"
          ? [{ startsAt: "asc" }]
          : [
              { isFeatured: "desc" },
              { endsAt: { sort: "asc", nulls: "last" } },
              { startsAt: "desc" },
            ],
      skip: options.page.skip,
      take: options.page.take,
    }),
    db.playChallenge.count({ where }),
  ]);
  return {
    items: await toCards(rows, userId, now),
    meta: buildPageMeta(options.page, total),
  };
}

/** Active challenges for the overview, featured first. */
export async function featuredChallenges(
  userId: string,
  take = 4,
  now = new Date(),
): Promise<ChallengeCard[]> {
  const rows = await db.playChallenge.findMany({
    where: { publication: "PUBLISHED", ...filterWhere("active", userId, now) },
    select: challengeCardSelect,
    orderBy: [{ isFeatured: "desc" }, { endsAt: { sort: "asc", nulls: "last" } }],
    take,
  });
  return toCards(rows, userId, now);
}

export interface ChallengeDetail extends ChallengeCard {
  instructions: string | null;
  requirements: string | null;
  passingScore: number | null;
  maxAttempts: number;
  questions: PublicQuizQuestion[];
  attemptsUsed: number;
  lastAttempt: { score: number; passed: boolean; completedAt: Date } | null;
  own: {
    status: "PENDING" | "APPROVED" | "REJECTED";
    note: string | null;
    reviewNote: string | null;
    createdAt: Date;
  } | null;
  /** Why the employee cannot submit now, or null. */
  block: ReturnType<typeof participationBlock>;
  /** Team challenges: validated participation per department, no names. */
  departments: { name: string; participants: number }[];
}

export async function getChallengeDetail(
  slug: string,
  userId: string,
  now = new Date(),
): Promise<ChallengeDetail | null> {
  const row = await db.playChallenge.findFirst({
    where: { slug, publication: "PUBLISHED" },
    select: {
      ...challengeCardSelect,
      instructions: true,
      requirements: true,
      passingScore: true,
      maxAttempts: true,
    },
  });
  if (!row) return null;
  const [card] = await toCards([row], userId, now);
  const localized = await localizeOne("playChallenge", row);
  if (!card || !localized) return null;

  const [questions, attempts, own, departmentRows] = await Promise.all([
    row.validationMethod === "QUIZ"
      ? db.playQuizQuestion.findMany({
          where: { challengeId: row.id },
          orderBy: { displayOrder: "asc" },
        })
      : Promise.resolve([]),
    db.playQuizAttempt.findMany({
      where: { challengeId: row.id, userId },
      orderBy: { completedAt: "desc" },
      select: { score: true, passed: true, completedAt: true },
    }),
    db.playParticipation.findUnique({
      where: { challengeId_userId: { challengeId: row.id, userId } },
      select: { status: true, note: true, reviewNote: true, createdAt: true },
    }),
    row.scope === "DEPARTMENT"
      ? db.playParticipation.groupBy({
          by: ["departmentId"],
          where: { challengeId: row.id, status: "APPROVED", departmentId: { not: null } },
          _count: { _all: true },
        })
      : Promise.resolve([]),
  ]);
  const departmentNames = await db.department.findMany({
    where: {
      id: {
        in: departmentRows.flatMap((item) =>
          item.departmentId ? [item.departmentId] : [],
        ),
      },
    },
    select: { id: true, name: true },
  });
  const names = new Map(departmentNames.map((item) => [item.id, item.name]));

  let block = participationBlock({
    state: card.state,
    ownStatus: own?.status ?? null,
    takenPlaces: card.participants,
    maxParticipants: card.maxParticipants,
  });
  if (!block && row.validationMethod === "QUIZ" && attempts.length >= row.maxAttempts) {
    block = "no_attempts_left";
  }

  return {
    ...card,
    instructions: localized.instructions,
    requirements: localized.requirements,
    passingScore: row.passingScore,
    maxAttempts: row.maxAttempts,
    questions: toPublicQuestions(
      questions.map((question) => ({
        id: question.id,
        prompt: question.prompt,
        kind: question.kind,
        options: Array.isArray(question.options) ? question.options.map(String) : [],
        correctIndex: question.correctIndex,
      })),
    ),
    attemptsUsed: attempts.length,
    lastAttempt: attempts[0] ?? null,
    own: own
      ? {
          ...own,
          reviewNote: row.validationMethod === "QUIZ" ? null : own.reviewNote,
        }
      : null,
    block,
    departments: departmentRows
      .map((item) => ({
        name: names.get(item.departmentId ?? "") ?? "—",
        participants: item._count._all,
      }))
      .sort((a, b) => b.participants - a.participants),
  };
}

// ───────────── Leaderboards ─────────────

export interface LeaderboardRow {
  position: number;
  userId: string;
  displayName: string;
  department: string | null;
  photoUrl: string | null;
  xp: number;
  isSelf: boolean;
}

/**
 * Individual ranking from verified ledger entries. Employees who opted out
 * are left out of the list (positions are counted without them); the viewer
 * always sees their own position.
 */
export async function individualLeaderboard(
  viewerId: string,
  period: RankingPeriod,
  page: PageRequest,
  now = new Date(),
): Promise<{ page: Paginated<LeaderboardRow>; self: LeaderboardRow | null }> {
  const totals = await xpTotals(rangeWhere(period, now));
  const hidden = await db.playProfile.findMany({
    where: { showOnLeaderboard: false, userId: { in: totals.map((row) => row.id) } },
    select: { userId: true },
  });
  const hiddenIds = new Set(hidden.map((row) => row.userId));
  const ranked = rankRows(
    totals.filter((row) => !hiddenIds.has(row.id) || row.id === viewerId),
  );
  const pageRows = ranked.slice(page.skip, page.skip + page.take);
  const selfRanked = ranked.find((row) => row.id === viewerId) ?? null;

  const ids = [
    ...new Set([...pageRows.map((row) => row.id), ...(selfRanked ? [viewerId] : [])]),
  ];
  const users = await db.user.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      email: true,
      profile: {
        select: {
          displayName: true,
          photoKey: true,
          department: { select: { name: true } },
        },
      },
    },
  });
  const byId = new Map(users.map((user) => [user.id, user]));
  const toRow = (row: (typeof ranked)[number]): LeaderboardRow => {
    const user = byId.get(row.id);
    return {
      position: row.position,
      userId: row.id,
      displayName: user?.profile?.displayName ?? user?.email ?? "—",
      department: user?.profile?.department?.name ?? null,
      photoUrl: profilePhotoUrl(row.id, user?.profile?.photoKey),
      xp: row.xp,
      isSelf: row.id === viewerId,
    };
  };
  return {
    page: { items: pageRows.map(toRow), meta: buildPageMeta(page, ranked.length) },
    self: selfRanked ? toRow(selfRanked) : null,
  };
}

export interface DepartmentRow {
  position: number;
  departmentId: string;
  name: string;
  xp: number;
  participants: number;
  members: number;
  /** Share of members with XP in the period (0–100). */
  participationRate: number;
}

/** Department ranking: totals and participation rates, never individual data. */
export async function departmentLeaderboard(
  period: RankingPeriod,
  now = new Date(),
): Promise<DepartmentRow[]> {
  const where: Prisma.PlayXpEntryWhereInput = {
    ...rangeWhere(period, now),
    departmentId: { not: null },
  };
  const [sums, people, departments] = await Promise.all([
    db.playXpEntry.groupBy({ by: ["departmentId"], where, _sum: { points: true } }),
    db.playXpEntry.groupBy({
      by: ["departmentId", "userId"],
      where,
      _sum: { points: true },
    }),
    db.department.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        _count: {
          select: { members: { where: { user: { status: "ACTIVE", deletedAt: null } } } },
        },
      },
    }),
  ]);
  const participants = people
    .filter((row) => (row._sum.points ?? 0) > 0)
    .reduce<Record<string, number>>(
      (acc, row) => ({
        ...acc,
        [row.departmentId ?? ""]: (acc[row.departmentId ?? ""] ?? 0) + 1,
      }),
      {},
    );
  const xpByDepartment = new Map(
    sums.map((row) => [row.departmentId ?? "", row._sum.points ?? 0]),
  );
  const ranked = rankRows(
    departments.map((department) => ({
      id: department.id,
      xp: xpByDepartment.get(department.id) ?? 0,
    })),
  );
  const info = new Map(departments.map((department) => [department.id, department]));
  return ranked.map((row) => {
    const department = info.get(row.id);
    const members = department?._count.members ?? 0;
    const active = participants[row.id] ?? 0;
    return {
      position: row.position,
      departmentId: row.id,
      name: department?.name ?? "—",
      xp: row.xp,
      participants: active,
      members,
      participationRate: members > 0 ? Math.round((active / members) * 100) : 0,
    };
  });
}

// ───────────── Achievements ─────────────

export async function listAchievements(userId: string) {
  const [badges, earned] = await Promise.all([
    db.playBadge.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        description: true,
        icon: true,
        criterion: true,
        threshold: true,
        category: { select: { id: true, name: true } },
        _count: { select: { awards: true } },
      },
    }),
    db.playUserBadge.findMany({
      where: { userId },
      select: { badgeId: true, awardedAt: true },
    }),
  ]);
  const localized = await localize("playBadge", badges, [
    nestedRelation<(typeof badges)[number], "category">("playCategory", "category"),
  ]);
  const earnedAt = new Map(earned.map((row) => [row.badgeId, row.awardedAt]));
  return localized.map((badge) => ({
    ...badge,
    holders: badge._count.awards,
    earnedAt: earnedAt.get(badge.id) ?? null,
  }));
}

/**
 * The most notable active badges of each person, for the directory cards
 * (see `featuredBadges`). People without badges are absent from the map.
 */
export async function featuredBadgesByUser(
  userIds: readonly string[],
): Promise<Map<string, HeldBadge[]>> {
  if (userIds.length === 0) return new Map();
  const awards = await db.playUserBadge.findMany({
    where: { userId: { in: [...userIds] }, badge: { isActive: true } },
    select: {
      userId: true,
      awardedAt: true,
      badge: {
        select: {
          id: true,
          name: true,
          icon: true,
          _count: { select: { awards: true } },
        },
      },
    },
  });
  const badges = await localize("playBadge", [
    ...new Map(awards.map((award) => [award.badge.id, award.badge])).values(),
  ]);
  const byId = new Map(badges.map((badge) => [badge.id, badge]));
  const held = new Map<string, HeldBadge[]>();
  for (const award of awards) {
    const badge = byId.get(award.badge.id) ?? award.badge;
    held.set(award.userId, [
      ...(held.get(award.userId) ?? []),
      {
        id: badge.id,
        name: badge.name,
        icon: badge.icon,
        holders: badge._count.awards,
        awardedAt: award.awardedAt,
      },
    ]);
  }
  return new Map([...held].map(([userId, list]) => [userId, featuredBadges(list)]));
}
