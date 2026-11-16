import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { localize, localizeOne } from "@/modules/translations/service";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import type { Principal } from "@/modules/authorization/policy";
import { audienceWhere } from "@/modules/news/audience";
import { manageableEventDepartmentIds } from "./access";

export interface EventFilters {
  from?: Date;
  to?: Date;
  departmentId?: string;
  kind?: string;
  includePast?: boolean;
}

const cardSelect = {
  id: true,
  slug: true,
  title: true,
  kind: true,
  startsAt: true,
  endsAt: true,
  isAllDay: true,
  locationText: true,
  rsvpEnabled: true,
  capacity: true,
  department: { select: { slug: true, name: true } },
  location: { select: { name: true } },
  _count: { select: { rsvps: { where: { status: "GOING" } } } },
} satisfies Prisma.EventSelect;

export type EventCard = Prisma.EventGetPayload<{ select: typeof cardSelect }>;

function visibleWhere(principal: Principal): Prisma.EventWhereInput {
  return { status: "PUBLISHED", deletedAt: null, ...audienceWhere(principal) };
}

export async function listEvents(
  principal: Principal,
  filters: EventFilters,
  page: PageRequest,
): Promise<Paginated<EventCard>> {
  const now = new Date();
  const where: Prisma.EventWhereInput = {
    AND: [
      visibleWhere(principal),
      filters.from ? { endsAt: { gte: filters.from } } : {},
      filters.to ? { startsAt: { lte: filters.to } } : {},
      !filters.from && !filters.includePast ? { endsAt: { gte: now } } : {},
      filters.departmentId ? { departmentId: filters.departmentId } : {},
      filters.kind ? { kind: filters.kind as EventCard["kind"] } : {},
    ],
  };
  const [items, total] = await Promise.all([
    db.event.findMany({
      where,
      select: cardSelect,
      orderBy: { startsAt: filters.includePast && !filters.from ? "desc" : "asc" },
      skip: page.skip,
      take: page.take,
    }),
    db.event.count({ where }),
  ]);
  return { items: await localize("event", items), meta: buildPageMeta(page, total) };
}

/** All visible events overlapping a month, for the calendar grid. */
export async function listEventsInRange(
  principal: Principal,
  from: Date,
  to: Date,
): Promise<EventCard[]> {
  const rows = await db.event.findMany({
    where: { ...visibleWhere(principal), startsAt: { lte: to }, endsAt: { gte: from } },
    select: cardSelect,
    orderBy: { startsAt: "asc" },
  });
  return localize("event", rows);
}

export async function getEventBySlug(slug: string, principal: Principal) {
  const event = await db.event.findFirst({
    where: { slug, ...visibleWhere(principal) },
    select: {
      ...cardSelect,
      description: true,
      organiserId: true,
      departmentId: true,
      status: true,
      group: { select: { slug: true, name: true } },
      attachments: {
        where: { isGallery: true },
        select: { asset: { select: { id: true, kind: true } } },
      },
      organiser: { select: { profile: { select: { userId: true, displayName: true } } } },
      rsvps: {
        where: { status: "GOING" },
        select: {
          user: {
            select: {
              profile: { select: { userId: true, displayName: true, photoKey: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
        take: 50,
      },
      _count: {
        select: {
          rsvps: { where: { status: "GOING" } },
        },
      },
    },
  });
  return localizeOne("event", event);
}

export type EventDetail = NonNullable<Awaited<ReturnType<typeof getEventBySlug>>>;

export function getOwnRsvp(eventId: string, userId: string) {
  return db.eventRsvp.findUnique({
    where: { eventId_userId: { eventId, userId } },
    select: { status: true, note: true },
  });
}

// ───────────────────────────── Management ─────────────────────────────

function managementScope(principal: Principal): Prisma.EventWhereInput {
  const departmentIds = manageableEventDepartmentIds(principal);
  if (departmentIds === null) return {};
  return {
    OR: [
      { organiserId: principal.userId },
      ...(departmentIds.length > 0 ? [{ departmentId: { in: departmentIds } }] : []),
    ],
  };
}

export async function listManagedEvents(principal: Principal, page: PageRequest) {
  const where: Prisma.EventWhereInput = {
    AND: [{ deletedAt: null }, managementScope(principal)],
  };
  const [items, total] = await Promise.all([
    db.event.findMany({
      where,
      select: {
        id: true,
        slug: true,
        title: true,
        kind: true,
        status: true,
        startsAt: true,
        organiserId: true,
        departmentId: true,
        department: { select: { name: true } },
        _count: { select: { rsvps: { where: { status: "GOING" } } } },
      },
      orderBy: { startsAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.event.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}

export function getEventForEdit(id: string) {
  return db.event.findFirst({
    where: { id, deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      kind: true,
      status: true,
      startsAt: true,
      endsAt: true,
      isAllDay: true,
      locationText: true,
      locationId: true,
      departmentId: true,
      groupId: true,
      organiserId: true,
      rsvpEnabled: true,
      capacity: true,
      reminderMinutes: true,
      attachments: {
        where: { isGallery: true },
        select: { asset: { select: { id: true, kind: true } } },
      },
      rsvps: {
        where: { status: "GOING" },
        select: {
          attendedAt: true,
          user: {
            select: { id: true, profile: { select: { displayName: true } } },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      audiences: {
        select: { type: true, departmentId: true, locationId: true, roleKey: true },
      },
      _count: { select: { rsvps: { where: { status: "GOING" } } } },
    },
  });
}

export type EventForEdit = NonNullable<Awaited<ReturnType<typeof getEventForEdit>>>;

/** Communities an event can be linked to (active ones), for the event form. */
export function listCommunityOptions(): Promise<{ id: string; name: string }[]> {
  return db.pulseGroup.findMany({
    where: { archivedAt: null },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/** Upcoming events hosted by a community that the viewer may see. */
export async function listCommunityEvents(
  principal: Principal,
  groupId: string,
  take = 3,
): Promise<EventCard[]> {
  const rows = await db.event.findMany({
    where: { ...visibleWhere(principal), groupId, endsAt: { gte: new Date() } },
    select: cardSelect,
    orderBy: { startsAt: "asc" },
    take,
  });
  return localize("event", rows);
}
