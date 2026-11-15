import "server-only";
import type { ContentStatus, RsvpStatus } from "@/generated/prisma/enums";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import { ForbiddenError, type Principal } from "@/modules/authorization/policy";
import { audienceRows, audienceSelectionFromRows } from "@/modules/news/audience";
import { notifyAudience, notifyUsers } from "@/modules/notifications/service";
import {
  canAccessEventManagement,
  canManageEvent,
  manageableEventDepartmentIds,
} from "./access";
import type { EventInput } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

export class EventFullError extends Error {
  constructor() {
    super("Event is at capacity");
    this.name = "EventFullError";
  }
}

async function resolveSlug(title: string, currentId?: string): Promise<string> {
  const base = slugify(title);
  const conflicts = await db.event.findMany({
    where: {
      slug: { startsWith: base },
      ...(currentId ? { id: { not: currentId } } : {}),
    },
    select: { slug: true },
  });
  return uniqueSlug(base, new Set(conflicts.map((row) => row.slug)));
}

function assertDepartmentAllowed(
  principal: Principal,
  departmentId: string | null,
): void {
  const allowed = manageableEventDepartmentIds(principal);
  if (allowed === null) return;
  if (!departmentId || !allowed.includes(departmentId)) {
    throw new ForbiddenError("events:manage_department");
  }
}

function eventData(input: EventInput) {
  return {
    title: input.title,
    description: input.description,
    kind: input.kind,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    isAllDay: input.isAllDay,
    locationText: input.locationText,
    locationId: input.locationId,
    departmentId: input.departmentId,
    rsvpEnabled: input.rsvpEnabled,
    capacity: input.capacity,
    reminderMinutes: input.reminderMinutes,
  };
}

function audienceData(input: EventInput) {
  return audienceRows({
    mode: input.audienceMode,
    departmentIds: input.audienceDepartmentIds,
    locationIds: input.audienceLocationIds,
    roleKeys: input.audienceRoleKeys,
  });
}

export async function createEvent(
  principal: Principal,
  input: EventInput,
): Promise<string> {
  if (!canAccessEventManagement(principal)) throw new ForbiddenError("events:manage");
  assertDepartmentAllowed(principal, input.departmentId);

  const slug = await resolveSlug(input.title);
  const event = await db.event.create({
    data: {
      ...eventData(input),
      slug,
      organiserId: principal.userId,
      status: "DRAFT",
      audiences: { create: audienceData(input) },
    },
    select: { id: true },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "event.create",
    entityType: "Event",
    entityId: event.id,
  });
  translateAfterSave("event", event.id);
  return event.id;
}

export async function updateEvent(
  principal: Principal,
  eventId: string,
  input: EventInput,
): Promise<void> {
  const existing = await db.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: {
      organiserId: true,
      departmentId: true,
      title: true,
      slug: true,
      status: true,
    },
  });
  if (!existing) throw new Error("Event not found");
  if (!canManageEvent(principal, existing)) throw new ForbiddenError("events:manage");
  assertDepartmentAllowed(principal, input.departmentId);

  const slug =
    existing.status === "PUBLISHED" || existing.title === input.title
      ? existing.slug
      : await resolveSlug(input.title, eventId);

  await db.$transaction([
    db.eventAudience.deleteMany({ where: { eventId } }),
    db.event.update({
      where: { id: eventId },
      data: { ...eventData(input), slug, audiences: { create: audienceData(input) } },
    }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "event.update",
    entityType: "Event",
    entityId: eventId,
  });
  translateAfterSave("event", eventId);
}

export async function setEventStatus(
  principal: Principal,
  eventId: string,
  status: Extract<ContentStatus, "DRAFT" | "PUBLISHED" | "ARCHIVED">,
): Promise<void> {
  const existing = await db.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: {
      organiserId: true,
      departmentId: true,
      status: true,
      slug: true,
      title: true,
      startsAt: true,
      audiences: {
        select: { type: true, departmentId: true, locationId: true, roleKey: true },
      },
    },
  });
  if (!existing) throw new Error("Event not found");
  if (!canManageEvent(principal, existing)) throw new ForbiddenError("events:manage");

  await db.event.update({ where: { id: eventId }, data: { status } });
  await writeAudit({
    actorId: principal.userId,
    action: `event.status.${status.toLowerCase()}`,
    entityType: "Event",
    entityId: eventId,
    metadata: { from: existing.status, to: status },
  });

  if (status === "PUBLISHED" && existing.status !== "PUBLISHED") {
    await notifyAudience(
      audienceSelectionFromRows(existing.audiences),
      {
        type: "EVENT_REMINDER",
        title: existing.title,
        body: existing.startsAt.toISOString().slice(0, 10),
        href: `/events/${existing.slug}`,
      },
      principal.userId,
    );
  }
}

export async function setRsvp(
  principal: Principal,
  eventId: string,
  status: RsvpStatus,
  note: string | null,
): Promise<void> {
  const event = await db.event.findFirst({
    where: { id: eventId, status: "PUBLISHED", deletedAt: null },
    select: {
      rsvpEnabled: true,
      capacity: true,
      organiserId: true,
      title: true,
      slug: true,
      _count: {
        select: {
          rsvps: { where: { status: "GOING", userId: { not: principal.userId } } },
        },
      },
    },
  });
  if (!event || !event.rsvpEnabled) throw new ForbiddenError("events:rsvp");
  if (
    status === "GOING" &&
    event.capacity !== null &&
    event._count.rsvps >= event.capacity
  ) {
    throw new EventFullError();
  }

  await db.eventRsvp.upsert({
    where: { eventId_userId: { eventId, userId: principal.userId } },
    update: { status, note },
    create: { eventId, userId: principal.userId, status, note },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "event.rsvp",
    entityType: "Event",
    entityId: eventId,
    metadata: { status },
  });
  if (status === "GOING") {
    await notifyUsers(
      [event.organiserId],
      { type: "EVENT_RSVP", title: event.title, href: `/events/${event.slug}` },
      principal.userId,
    );
  }
}

export async function softDeleteEvent(
  principal: Principal,
  eventId: string,
): Promise<void> {
  const existing = await db.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: { organiserId: true, departmentId: true },
  });
  if (!existing) throw new Error("Event not found");
  if (!canManageEvent(principal, existing)) throw new ForbiddenError("events:manage");
  await db.event.update({ where: { id: eventId }, data: { deletedAt: new Date() } });
  await writeAudit({
    actorId: principal.userId,
    action: "event.delete",
    entityType: "Event",
    entityId: eventId,
  });
}
