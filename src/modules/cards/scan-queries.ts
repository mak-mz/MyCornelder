import "server-only";
import { db } from "@/lib/db";
import {
  type CardInGroup,
  type PeriodSummaries,
  type ScanGroup,
  type ScanSummary,
  groupScanCounts,
  scanPeriods,
  summariseSources,
} from "./scan-stats";

/** Scan counts read from the database (see `scan-stats.ts`). */

async function sourceSummary(since: Date, cardId?: string): Promise<ScanSummary> {
  const rows = await db.cardScan.groupBy({
    by: ["source"],
    where: { createdAt: { gte: since }, ...(cardId ? { cardId } : {}) },
    _count: { _all: true },
  });
  return summariseSources(
    rows.map((row) => ({ source: row.source, count: row._count._all })),
  );
}

async function periodSummaries(now: Date, cardId?: string): Promise<PeriodSummaries> {
  const { recentSince, yearSince } = scanPeriods(now);
  const [recent, year] = await Promise.all([
    sourceSummary(recentSince, cardId),
    sourceSummary(yearSince, cardId),
  ]);
  return { recent, year };
}

/** The holder's own card: scans per source, last 30 days and 12 months. */
export function ownCardScans(cardId: string, now = new Date()): Promise<PeriodSummaries> {
  return periodSummaries(now, cardId);
}

async function scansByCard(since: Date): Promise<Map<string, number>> {
  const rows = await db.cardScan.groupBy({
    by: ["cardId"],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.cardId, row._count._all]));
}

export interface ScanAnalytics extends PeriodSummaries {
  byTemplate: ScanGroup[];
  byDepartment: ScanGroup[];
}

/** Every card's scans, per source, template and department (`cards:view_analytics`). */
export async function scanAnalytics(now = new Date()): Promise<ScanAnalytics> {
  const { recentSince, yearSince } = scanPeriods(now);
  const [totals, recentByCard, yearByCard] = await Promise.all([
    periodSummaries(now),
    scansByCard(recentSince),
    scansByCard(yearSince),
  ]);
  const cards = await db.businessCard.findMany({
    where: { id: { in: [...yearByCard.keys()] } },
    select: {
      id: true,
      template: { select: { id: true, name: true } },
      user: {
        select: {
          profile: { select: { department: { select: { id: true, name: true } } } },
        },
      },
    },
  });
  const byTemplate: CardInGroup[] = cards.map((card) => ({
    id: card.id,
    group: { key: card.template.id, name: card.template.name },
  }));
  const byDepartment: CardInGroup[] = cards.map((card) => {
    const department = card.user?.profile?.department;
    return {
      id: card.id,
      group: department ? { key: department.id, name: department.name } : null,
    };
  });
  return {
    ...totals,
    byTemplate: groupScanCounts(byTemplate, recentByCard, yearByCard),
    byDepartment: groupScanCounts(byDepartment, recentByCard, yearByCard),
  };
}
