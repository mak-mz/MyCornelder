import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/principal";
import { mediaUrl } from "@/lib/media";
import { profilePhotoUrl } from "@/lib/photos";
import { type Principal, can } from "@/modules/authorization/policy";
import { type Celebration, listCelebrations } from "@/modules/dashboard/queries";
import { audienceWhere } from "@/modules/news/audience";
import { listFeaturedArticles } from "@/modules/news/queries";
import { listApprovedRecognition } from "@/modules/recognition/queries";
import { getBooleanSetting } from "@/modules/settings/service";
import { visibleGroupWhere, visiblePostWhere } from "./access";
import { displayNames } from "./guards";
import { excerpt, plainText } from "./mentions";
import { localize, localizeExcept, nestedRelation } from "@/modules/translations/service";

const SIDEBAR_ITEMS = 4;
const UPCOMING_EVENT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface GroupCard {
  id: string;
  slug: string;
  name: string;
  description: string;
  visibility: "PUBLIC" | "PRIVATE";
  coverUrl: string | null;
  memberCount: number;
  /** The viewer's membership: null when not a member. */
  membership: "ACTIVE" | "INVITED" | "REQUESTED" | null;
}

const groupSelect = (viewerId: string) =>
  ({
    id: true,
    slug: true,
    name: true,
    description: true,
    visibility: true,
    coverId: true,
    _count: { select: { members: { where: { status: "ACTIVE" } } } },
    members: { where: { userId: viewerId }, select: { status: true }, take: 1 },
  }) as const;

type GroupRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  visibility: "PUBLIC" | "PRIVATE";
  coverId: string | null;
  _count: { members: number };
  members: { status: "ACTIVE" | "INVITED" | "REQUESTED" }[];
};

function toGroupCard(row: GroupRow): GroupCard {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    visibility: row.visibility,
    coverUrl: row.coverId ? mediaUrl(row.coverId) : null,
    memberCount: row._count.members,
    membership: row.members[0]?.status ?? null,
  };
}

/** Communities the viewer may see, alphabetically (search by name optional). */
export async function listVisibleGroups(
  principal: Principal,
  query?: string,
): Promise<GroupCard[]> {
  const term = query?.trim();
  const rows = await db.pulseGroup.findMany({
    where: {
      ...visibleGroupWhere(principal),
      ...(term ? { name: { contains: term, mode: "insensitive" as const } } : {}),
    },
    select: groupSelect(principal.userId),
    orderBy: { name: "asc" },
  });
  return (await localize("pulseGroup", rows)).map(toGroupCard);
}

/** Public communities with the most members, for the right sidebar. */
async function listPopularGroups(principal: Principal): Promise<GroupCard[]> {
  const rows = await db.pulseGroup.findMany({
    where: { archivedAt: null, visibility: "PUBLIC" },
    select: groupSelect(principal.userId),
    orderBy: [{ members: { _count: "desc" } }, { name: "asc" }],
    take: SIDEBAR_ITEMS,
  });
  return (await localize("pulseGroup", rows)).map(toGroupCard);
}

export interface SidebarEvent {
  id: string;
  slug: string;
  title: string;
  startsAt: Date;
  locationText: string | null;
}

async function listUpcomingEvents(principal: Principal): Promise<SidebarEvent[]> {
  if (!can(principal, "events:view")) return [];
  const now = new Date();
  return db.event.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      startsAt: { gte: now, lte: new Date(now.getTime() + UPCOMING_EVENT_DAYS * DAY_MS) },
      ...audienceWhere(principal),
    },
    select: { id: true, slug: true, title: true, startsAt: true, locationText: true },
    orderBy: { startsAt: "asc" },
    take: SIDEBAR_ITEMS,
  });
}

export interface RecognisedColleague {
  id: string;
  title: string;
  userId: string;
  displayName: string;
  photoUrl: string | null;
}

async function listRecentlyRecognised(
  principal: Principal,
): Promise<RecognisedColleague[]> {
  if (!can(principal, "recognition:view")) return [];
  const { items } = await listApprovedRecognition({
    page: 1,
    pageSize: SIDEBAR_ITEMS,
    skip: 0,
    take: SIDEBAR_ITEMS,
  });
  return items.flatMap((item) => {
    const profile = item.recipient?.profile;
    if (!profile) return [];
    return [
      {
        id: item.id,
        title: item.title,
        userId: profile.userId,
        displayName: profile.displayName,
        photoUrl: profilePhotoUrl(profile.userId, profile.photoKey),
      },
    ];
  });
}

async function listBirthdays(user: CurrentUser): Promise<Celebration[]> {
  if (!can(user.principal, "recognition:view")) return [];
  if (!(await getBooleanSetting("dashboard.showCelebrations"))) return [];
  const all = await listCelebrations(new Date(), user.id);
  return all.filter((entry) => entry.kind === "birthday").slice(0, SIDEBAR_ITEMS);
}

/** Everything the Pulse right sidebar shows; each block respects permissions. */
export async function getPulseSidebar(user: CurrentUser) {
  const { principal } = user;
  const [announcements, events, birthdays, recognised, communities] = await Promise.all([
    can(principal, "news:view")
      ? listFeaturedArticles(principal, 3)
      : Promise.resolve([]),
    listUpcomingEvents(principal),
    listBirthdays(user),
    listRecentlyRecognised(principal),
    listPopularGroups(principal),
  ]);
  return { announcements, events, birthdays, recognised, communities };
}

export type PulseSidebarData = Awaited<ReturnType<typeof getPulseSidebar>>;

export interface ProfilePostSummary {
  id: string;
  excerpt: string;
  createdAt: Date;
  groupName: string | null;
}

const PROFILE_POSTS = 3;
const PROFILE_EXCERPT = 160;

/** A colleague's latest posts the viewer may see (never private ones). */
export async function listRecentPostsByAuthor(
  principal: Principal,
  authorId: string,
): Promise<ProfilePostSummary[]> {
  if (!can(principal, "pulse:view")) return [];
  const sourceRows = await db.pulsePost.findMany({
    where: { AND: [visiblePostWhere(principal), { authorId }] },
    select: {
      id: true,
      body: true,
      createdAt: true,
      group: { select: { id: true, name: true } },
      mentions: { select: { userId: true } },
    },
    orderBy: { createdAt: "desc" },
    take: PROFILE_POSTS,
  });
  const rows = await localizeExcept(
    "pulsePost",
    sourceRows,
    () => authorId === principal.userId,
    [nestedRelation("pulseGroup", "group")],
  );
  const names = await displayNames(
    rows.flatMap((row) => row.mentions.map((m) => m.userId)),
  );
  return rows.map((row) => ({
    id: row.id,
    excerpt: excerpt(plainText(row.body, names), PROFILE_EXCERPT),
    createdAt: row.createdAt,
    groupName: row.group?.name ?? null,
  }));
}
