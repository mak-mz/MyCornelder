import type { CardScanSource } from "@/generated/prisma/enums";

/**
 * Scan counts as the holder and the analytics page show them. Kept free of
 * I/O so it is tested on its own; `scan-queries.ts` reads the database.
 */

export const SCAN_SOURCES: readonly CardScanSource[] = ["QR", "NFC", "LINK", "WALLET"];

export interface ScanSummary {
  bySource: Readonly<Record<CardScanSource, number>>;
  total: number;
}

export interface SourceCount {
  source: CardScanSource;
  count: number;
}

/** Every source with its count, zero for the ones never used. */
export function summariseSources(rows: readonly SourceCount[]): ScanSummary {
  const counts = new Map(rows.map((row) => [row.source, row.count]));
  const bySource = Object.fromEntries(
    SCAN_SOURCES.map((source) => [source, counts.get(source) ?? 0]),
  ) as Record<CardScanSource, number>;
  return {
    bySource,
    total: SCAN_SOURCES.reduce((sum, source) => sum + bySource[source], 0),
  };
}

/** Scans in the last 30 days and in the last 12 months. */
export interface PeriodSummaries {
  recent: ScanSummary;
  year: ScanSummary;
}

const RECENT_DAYS = 30;
const YEAR_MONTHS = 12;

export interface ScanPeriods {
  recentSince: Date;
  yearSince: Date;
}

/** The two windows shown: the last 30 days and the last 12 months. */
export function scanPeriods(now: Date): ScanPeriods {
  const recentSince = new Date(now);
  recentSince.setUTCDate(recentSince.getUTCDate() - RECENT_DAYS);
  const yearSince = new Date(now);
  yearSince.setUTCMonth(yearSince.getUTCMonth() - YEAR_MONTHS);
  return { recentSince, yearSince };
}

/** A template or department; null for cards with none (no department). */
export interface ScanGroupRef {
  key: string;
  name: string;
}

export interface CardInGroup {
  id: string;
  group: ScanGroupRef | null;
}

export interface ScanGroup {
  key: string | null;
  name: string | null;
  /** Cards scanned at least once in the last 12 months. */
  cards: number;
  recent: number;
  year: number;
}

function byBusiest(a: ScanGroup, b: ScanGroup): number {
  if (a.year !== b.year) return b.year - a.year;
  if (a.name === null) return 1;
  if (b.name === null) return -1;
  return a.name.localeCompare(b.name);
}

/**
 * Adds up each group's cards: scans per card in the last 30 days and the last
 * 12 months. Cards with no scans in the year are left out; busiest group first.
 */
export function groupScanCounts(
  cards: readonly CardInGroup[],
  recentByCard: ReadonlyMap<string, number>,
  yearByCard: ReadonlyMap<string, number>,
): ScanGroup[] {
  const groups = new Map<string | null, ScanGroup>();
  for (const card of cards) {
    const year = yearByCard.get(card.id) ?? 0;
    if (year === 0) continue;
    const key = card.group?.key ?? null;
    const current = groups.get(key) ?? {
      key,
      name: card.group?.name ?? null,
      cards: 0,
      recent: 0,
      year: 0,
    };
    groups.set(key, {
      ...current,
      cards: current.cards + 1,
      recent: current.recent + (recentByCard.get(card.id) ?? 0),
      year: current.year + year,
    });
  }
  return [...groups.values()].sort(byBusiest);
}
