import "server-only";
import {
  type CelebrationKey,
  congratulationStats,
  statsKey,
} from "@/modules/congratulations/queries";
import type { CurrentUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { localize } from "@/modules/translations/service";
import { profilePhotoUrl } from "@/lib/photos";
import { can } from "@/modules/authorization/policy";
import { getBooleanSetting } from "@/modules/settings/service";
import {
  listPendingAcknowledgements,
  listRecentDocuments,
} from "@/modules/documents/queries";
import { audienceWhere } from "@/modules/news/audience";
import {
  listDepartmentArticles,
  listFeaturedArticles,
  listPendingConfirmations,
  listPublishedArticles,
} from "@/modules/news/queries";

const DAY_MS = 24 * 60 * 60 * 1000;
const UPCOMING_DAYS = 14;
const BIRTHDAY_WINDOW_DAYS = 7;
const MAX_CELEBRATIONS = 6;

export interface Celebration {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  /** Same photo as the directory card. */
  photoUrl: string | null;
  date: Date;
  kind: "birthday" | "anniversary";
  years?: number;
  /** Congratulations already received for this occurrence. */
  congratulations: number;
  /** The viewer's own message, when they already congratulated. */
  myMessage: string | null;
}

function nextOccurrence(date: Date, now: Date): Date {
  const thisYear = new Date(
    Date.UTC(now.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  if (thisYear >= now) return thisYear;
  return new Date(
    Date.UTC(now.getUTCFullYear() + 1, date.getUTCMonth(), date.getUTCDate()),
  );
}

/** Today's calendar date in Mozambique, as UTC midnight (how birth dates are stored). */
export function maputoToday(now: Date): Date {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Maputo",
  })
    .format(now)
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

/** Birthdays and work anniversaries in the next week, respecting privacy flags. */
async function listCelebrations(now: Date, viewerId: string): Promise<Celebration[]> {
  const profiles = await db.employeeProfile.findMany({
    where: {
      user: { status: "ACTIVE", deletedAt: null },
      OR: [
        { birthDate: { not: null }, showBirthday: true },
        { hireDate: { not: null }, showHireDate: true },
      ],
    },
    select: {
      userId: true,
      displayName: true,
      photoKey: true,
      jobTitle: true,
      birthDate: true,
      hireDate: true,
      showBirthday: true,
      showHireDate: true,
    },
  });

  const today = maputoToday(now);
  const windowEnd = new Date(today.getTime() + BIRTHDAY_WINDOW_DAYS * DAY_MS);

  const upcoming = profiles
    .flatMap<Celebration>((profile) => {
      const base = {
        userId: profile.userId,
        displayName: profile.displayName,
        jobTitle: profile.jobTitle,
        photoUrl: profilePhotoUrl(profile.userId, profile.photoKey),
        congratulations: 0,
        myMessage: null,
      };
      const entries: Celebration[] = [];
      if (profile.showBirthday && profile.birthDate) {
        entries.push({
          ...base,
          date: nextOccurrence(profile.birthDate, today),
          kind: "birthday",
        });
      }
      if (profile.showHireDate && profile.hireDate) {
        const date = nextOccurrence(profile.hireDate, today);
        const years = date.getUTCFullYear() - profile.hireDate.getUTCFullYear();
        if (years > 0) entries.push({ ...base, date, kind: "anniversary", years });
      }
      return entries;
    })
    .filter((entry) => entry.date <= windowEnd)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, MAX_CELEBRATIONS);
  return withCongratulations(upcoming, viewerId);
}

function celebrationKey(entry: Celebration): CelebrationKey {
  return {
    userId: entry.userId,
    occasion: entry.kind === "birthday" ? "BIRTHDAY" : "WORK_ANNIVERSARY",
    year: entry.date.getUTCFullYear(),
  };
}

async function withCongratulations(
  entries: Celebration[],
  viewerId: string,
): Promise<Celebration[]> {
  const stats = await congratulationStats(entries.map(celebrationKey), viewerId);
  return entries.map((entry) => {
    const found = stats.get(statsKey(celebrationKey(entry)));
    return found
      ? { ...entry, congratulations: found.count, myMessage: found.mine }
      : entry;
  });
}

export async function getDashboardData(user: CurrentUser) {
  const { principal } = user;
  const now = new Date();
  const horizon = new Date(now.getTime() + UPCOMING_DAYS * DAY_MS);
  const canSeeDocuments = can(principal, "documents:view");

  const [
    featured,
    latest,
    pendingReads,
    pendingAcks,
    recentDocuments,
    departmentArticles,
    rawEvents,
    rawServices,
    celebrations,
  ] = await Promise.all([
    listFeaturedArticles(principal, 3),
    listPublishedArticles(principal, {}, { page: 1, pageSize: 6, skip: 0, take: 6 }),
    listPendingConfirmations(principal),
    canSeeDocuments ? listPendingAcknowledgements(principal) : Promise.resolve([]),
    canSeeDocuments ? listRecentDocuments(principal, 5) : Promise.resolve([]),
    principal.departmentId
      ? listDepartmentArticles(principal, principal.departmentId, 3)
      : Promise.resolve([]),
    db.event.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        startsAt: { gte: now, lte: horizon },
        ...audienceWhere(principal),
      },
      select: {
        id: true,
        slug: true,
        title: true,
        startsAt: true,
        locationText: true,
        kind: true,
      },
      orderBy: { startsAt: "asc" },
      take: 5,
    }),
    db.serviceLink.findMany({
      where: {
        isActive: true,
        ...audienceWhere(principal, { relation: "visibility", withLocation: false }),
      },
      select: {
        id: true,
        title: true,
        url: true,
        icon: true,
        isExternal: true,
        description: true,
      },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      take: 8,
    }),
    can(principal, "recognition:view") &&
    (await getBooleanSetting("dashboard.showCelebrations"))
      ? listCelebrations(now, user.id)
      : Promise.resolve([]),
  ]);

  const [events, services] = await Promise.all([
    localize("event", rawEvents),
    localize("service", rawServices),
  ]);
  const featuredIds = new Set(featured.map((article) => article.id));
  return {
    featured,
    latest: latest.items.filter((article) => !featuredIds.has(article.id)).slice(0, 4),
    pendingReads,
    pendingAcks,
    recentDocuments,
    departmentArticles,
    events,
    services,
    celebrations,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
