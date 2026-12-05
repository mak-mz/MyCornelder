import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { CardStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { type PageRequest, buildPageMeta } from "@/lib/pagination";
import type { CardPeopleFilters } from "./admin-filters";
import type { IssueCandidate, TemplateRule } from "./issuing";

/** Reads for the card administration pages (`/admin/cards`). */

/** People who can hold a card: active accounts with an employee profile. */
const HOLDER_WHERE: Prisma.UserWhereInput = {
  deletedAt: null,
  status: "ACTIVE",
  profile: { isNot: null },
};

export interface CardOverview {
  byStatus: Record<CardStatus, number>;
  /** Issued but not yet published by the holder (draft, or active without consent). */
  pendingConsent: number;
  /** Active employees with no card yet. */
  withoutCard: number;
}

/** Cards the holder has not published yet: draft, or active without consent. */
const PENDING_CARD: Prisma.BusinessCardWhereInput = {
  status: { in: ["DRAFT", "ACTIVE"] },
  publishConsentAt: null,
};

/** Counts cover current holders only, so they match the lists they link to. */
export async function cardOverview(): Promise<CardOverview> {
  const held: Prisma.BusinessCardWhereInput = { user: { is: HOLDER_WHERE } };
  const [groups, pendingConsent, withoutCard] = await Promise.all([
    db.businessCard.groupBy({
      by: ["status"],
      where: held,
      _count: { _all: true },
    }),
    db.businessCard.count({ where: { AND: [held, PENDING_CARD] } }),
    db.user.count({ where: { ...HOLDER_WHERE, businessCard: { is: null } } }),
  ]);
  const empty: Record<CardStatus, number> = {
    DRAFT: 0,
    ACTIVE: 0,
    SUSPENDED: 0,
    REVOKED: 0,
  };
  const byStatus = groups.reduce(
    (counts, group) => ({ ...counts, [group.status]: group._count._all }),
    empty,
  );
  return { byStatus, pendingConsent, withoutCard };
}

/** Current holders whose card waits for their consent (draft, or active without it). */
export async function waitingHolderIds(): Promise<string[]> {
  const cards = await db.businessCard.findMany({
    where: { AND: [{ user: { is: HOLDER_WHERE } }, PENDING_CARD] },
    select: { userId: true },
  });
  return cards.flatMap((card) => (card.userId ? [card.userId] : []));
}

function cardWhere(status: CardPeopleFilters["status"]): Prisma.UserWhereInput {
  if (!status) return {};
  if (status === "NONE") return { businessCard: { is: null } };
  if (status === "PENDING") return { businessCard: { is: PENDING_CARD } };
  return { businessCard: { is: { status } } };
}

/** Each filter is its own AND clause, so none can overwrite another's keys. */
function peopleWhere(filters: CardPeopleFilters): Prisma.UserWhereInput {
  const q = filters.q?.trim();
  const clauses: Prisma.UserWhereInput[] = [
    HOLDER_WHERE,
    cardWhere(filters.status),
    filters.departmentId
      ? { profile: { is: { departmentId: filters.departmentId } } }
      : {},
    filters.locationId ? { profile: { is: { locationId: filters.locationId } } } : {},
    q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { profile: { is: { displayName: { contains: q, mode: "insensitive" } } } },
            { profile: { is: { employeeNo: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {},
  ];
  return { AND: clauses };
}

const PERSON_SELECT = {
  id: true,
  email: true,
  profile: {
    select: {
      displayName: true,
      jobTitle: true,
      department: { select: { name: true } },
      location: { select: { name: true } },
    },
  },
  businessCard: {
    select: {
      id: true,
      slug: true,
      status: true,
      publishConsentAt: true,
      template: { select: { name: true } },
    },
  },
} satisfies Prisma.UserSelect;

export async function listCardPeople(filters: CardPeopleFilters, page: PageRequest) {
  const where = peopleWhere(filters);
  const [items, total] = await Promise.all([
    db.user.findMany({
      where,
      select: PERSON_SELECT,
      orderBy: [{ profile: { lastName: "asc" } }, { email: "asc" }],
      skip: page.skip,
      take: page.take,
    }),
    db.user.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}

export type CardPersonRow = Awaited<ReturnType<typeof listCardPeople>>["items"][number];

/** The ticked people (`userIds`), or everyone in the filter without a card. */
export async function issueCandidates(
  filters: CardPeopleFilters,
  userIds?: readonly string[],
): Promise<IssueCandidate[]> {
  // Issuing to everyone in the filter only looks at people without a card.
  const where = userIds
    ? { AND: [peopleWhere(filters), { id: { in: [...userIds] } }] }
    : peopleWhere({ ...filters, status: "NONE" });
  const people = await db.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      profile: { select: { displayName: true, departmentId: true, locationId: true } },
      businessCard: { select: { id: true } },
    },
  });
  return people.map((person) => ({
    userId: person.id,
    displayName: person.profile?.displayName ?? person.email,
    departmentId: person.profile?.departmentId ?? null,
    locationId: person.profile?.locationId ?? null,
    hasCard: person.businessCard !== null,
  }));
}

/** Live templates and who they are for, for `pickTemplate`. */
export function listTemplateRules(): Promise<TemplateRule[]> {
  return db.cardTemplate.findMany({
    where: { archivedAt: null },
    select: { id: true, isDefault: true, departmentId: true, locationId: true },
  });
}

export function listTemplateOptions() {
  return db.cardTemplate.findMany({
    where: { archivedAt: null },
    select: { id: true, name: true, isDefault: true },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function listFilterOptions() {
  const [departments, locations] = await Promise.all([
    db.department.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { departments, locations };
}

/**
 * Every slug ever handed out, revoked and detached cards included, so an old
 * printed QR code never opens someone else's card.
 */
export async function takenSlugs(): Promise<Set<string>> {
  const cards = await db.businessCard.findMany({ select: { slug: true } });
  return new Set(cards.map((card) => card.slug));
}

/** One card with what the admin card page shows. */
export function findCardForAdmin(cardId: string) {
  return db.businessCard.findUnique({
    where: { id: cardId },
    select: {
      id: true,
      slug: true,
      status: true,
      publishConsentAt: true,
      templateId: true,
      overrides: true,
      version: true,
      createdAt: true,
      updatedAt: true,
      googleObjectId: true,
      _count: { select: { registrations: true } },
      template: { select: { name: true } },
      issuedBy: { select: { profile: { select: { displayName: true } }, email: true } },
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          profile: {
            select: {
              displayName: true,
              jobTitle: true,
              department: { select: { name: true } },
            },
          },
        },
      },
    },
  });
}

export type AdminCard = NonNullable<Awaited<ReturnType<typeof findCardForAdmin>>>;

/** Published cards matching the filters, for the printable QR sheet. */
export function listPrintableCards(filters: CardPeopleFilters) {
  return db.businessCard.findMany({
    where: {
      status: "ACTIVE",
      publishConsentAt: { not: null },
      user: { is: peopleWhere({ ...filters, status: undefined }) },
    },
    select: {
      slug: true,
      template: { select: { qr: true } },
      user: { select: { profile: { select: { displayName: true, jobTitle: true } } } },
    },
    orderBy: { user: { profile: { lastName: "asc" } } },
  });
}
