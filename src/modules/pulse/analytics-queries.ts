import "server-only";
import { db } from "@/lib/db";
import { type AnalyticsRange, percentage } from "./analytics-range";

/**
 * Engagement indicators for the CdM Pulse administration (pulse:analytics).
 * Everything is aggregated: no figure is broken down per employee, and
 * departments are compared by participation rate (share of people who took
 * part), never by volume, and only when they have enough people for the
 * figure not to point at anyone. Activity is not a measure of performance.
 */

/** Departments smaller than this are left out of the comparison. */
export const MIN_DEPARTMENT_SIZE = 5;
const TOP = 5;

export interface CommunityActivity {
  name: string;
  slug: string;
  posts: number;
  comments: number;
}

export interface DepartmentParticipation {
  name: string;
  employees: number;
  rate: number;
}

export interface PulseAnalytics {
  employees: number;
  activeUsers: number;
  participants: number;
  participationRate: number;
  posts: number;
  comments: number;
  reactions: number;
  recognitions: number;
  events: number;
  eventRsvps: number;
  attendances: number;
  ideasSubmitted: number;
  ideasCompleted: number;
  topCommunities: CommunityActivity[];
  departments: DepartmentParticipation[];
}

function between(range: AnalyticsRange) {
  return { gte: range.start, lt: range.end };
}

async function countParticipants(range: AnalyticsRange): Promise<number> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM (
      SELECT "authorId" AS id FROM "PulsePost"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end} AND "deletedAt" IS NULL
      UNION
      SELECT "authorId" FROM "PulseComment"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end} AND "deletedAt" IS NULL
      UNION
      SELECT "userId" FROM "PulseReaction"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end}
    ) AS participants`;
  return rows[0]?.count ?? 0;
}

async function countActiveUsers(range: AnalyticsRange): Promise<number> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    SELECT count(DISTINCT "actorId")::int AS count FROM "AuditLog"
    WHERE "action" = 'auth.login.success'
      AND "createdAt" >= ${range.start} AND "createdAt" < ${range.end}`;
  return rows[0]?.count ?? 0;
}

async function topCommunities(range: AnalyticsRange): Promise<CommunityActivity[]> {
  return db.$queryRaw<CommunityActivity[]>`
    SELECT g."name", g."slug",
      count(DISTINCT p."id")::int AS posts,
      count(DISTINCT c."id")::int AS comments
    FROM "PulseGroup" g
    LEFT JOIN "PulsePost" p ON p."groupId" = g."id" AND p."deletedAt" IS NULL
      AND p."createdAt" >= ${range.start} AND p."createdAt" < ${range.end}
    LEFT JOIN "PulsePost" cp ON cp."groupId" = g."id"
    LEFT JOIN "PulseComment" c ON c."postId" = cp."id" AND c."deletedAt" IS NULL
      AND c."createdAt" >= ${range.start} AND c."createdAt" < ${range.end}
    WHERE g."archivedAt" IS NULL
    GROUP BY g."id", g."name", g."slug"
    HAVING count(DISTINCT p."id") + count(DISTINCT c."id") > 0
    ORDER BY count(DISTINCT p."id") + count(DISTINCT c."id") DESC, g."name"
    LIMIT ${TOP}`;
}

async function departmentParticipation(
  range: AnalyticsRange,
): Promise<DepartmentParticipation[]> {
  const rows = await db.$queryRaw<
    { name: string; employees: number; participants: number }[]
  >`
    WITH participants AS (
      SELECT "authorId" AS id FROM "PulsePost"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end} AND "deletedAt" IS NULL
      UNION
      SELECT "authorId" FROM "PulseComment"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end} AND "deletedAt" IS NULL
      UNION
      SELECT "userId" FROM "PulseReaction"
        WHERE "createdAt" >= ${range.start} AND "createdAt" < ${range.end}
    )
    SELECT d."name",
      count(DISTINCT ep."userId")::int AS employees,
      count(DISTINCT pa."id")::int AS participants
    FROM "Department" d
    JOIN "EmployeeProfile" ep ON ep."departmentId" = d."id"
    JOIN "User" u ON u."id" = ep."userId" AND u."status" = 'ACTIVE' AND u."deletedAt" IS NULL
    LEFT JOIN participants pa ON pa."id" = ep."userId"
    GROUP BY d."id", d."name"
    HAVING count(DISTINCT ep."userId") >= ${MIN_DEPARTMENT_SIZE}`;
  return rows
    .map((row) => ({
      name: row.name,
      employees: row.employees,
      rate: percentage(row.participants, row.employees),
    }))
    .sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name))
    .slice(0, TOP);
}

export async function getPulseAnalytics(range: AnalyticsRange): Promise<PulseAnalytics> {
  const created = { createdAt: between(range) };
  const [
    employees,
    activeUsers,
    participants,
    posts,
    comments,
    reactions,
    recognitions,
    events,
    eventRsvps,
    attendances,
    ideasSubmitted,
    ideasCompleted,
    communities,
    departments,
  ] = await Promise.all([
    db.user.count({ where: { status: "ACTIVE", deletedAt: null } }),
    countActiveUsers(range),
    countParticipants(range),
    db.pulsePost.count({ where: { ...created, deletedAt: null } }),
    db.pulseComment.count({ where: { ...created, deletedAt: null } }),
    db.pulseReaction.count({ where: created }),
    db.recognitionPost.count({
      where: { moderation: "APPROVED", deletedAt: null, publishedAt: between(range) },
    }),
    db.event.count({
      where: { status: "PUBLISHED", deletedAt: null, startsAt: between(range) },
    }),
    db.eventRsvp.count({
      where: {
        status: "GOING",
        event: { status: "PUBLISHED", deletedAt: null, startsAt: between(range) },
      },
    }),
    db.eventRsvp.count({ where: { attendedAt: between(range) } }),
    db.pulseIdea.count({ where: created }),
    db.pulseIdea.count({
      where: { status: "COMPLETED", statusChangedAt: between(range) },
    }),
    topCommunities(range),
    departmentParticipation(range),
  ]);
  return {
    employees,
    activeUsers,
    participants,
    participationRate: percentage(participants, employees),
    posts,
    comments,
    reactions,
    recognitions,
    events,
    eventRsvps,
    attendances,
    ideasSubmitted,
    ideasCompleted,
    topCommunities: communities,
    departments,
  };
}
