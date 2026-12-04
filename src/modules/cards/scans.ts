import type { CardScanSource } from "@/generated/prisma/enums";
import type { LogError } from "./public-routes";

/**
 * Scan counting (CdM Cards, phase 9). A card's QR code, NFC tag, shared link
 * and wallet pass open its page with `?s=qr|nfc|link|wallet`; each opening is
 * one `CardScan` row with the card and the source, nothing else: no IP, user
 * agent or cookie. Kept free of I/O so it is tested on its own; `scan-store.ts`
 * wires it to the database.
 */

const SOURCES: ReadonlyMap<string, CardScanSource> = new Map([
  ["qr", "QR"],
  ["nfc", "NFC"],
  ["link", "LINK"],
  ["wallet", "WALLET"],
]);

/** The source named by `?s=`, or null when there is none we know. */
export function parseScanSource(
  value: string | readonly string[] | undefined,
): CardScanSource | null {
  const first = typeof value === "string" ? value : value?.[0];
  return first === undefined ? null : (SOURCES.get(first) ?? null);
}

/** Scans are kept this long, then purged. */
export const SCAN_RETENTION_MONTHS = 24;

/** Scans older than this are purged. */
export function scanRetentionCutoff(now: Date): Date {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - SCAN_RETENTION_MONTHS);
  return cutoff;
}

/**
 * Crawlers, link-preview fetchers (a link pasted in WhatsApp, Slack, e-mail)
 * and scripts: their openings are not scans. Read from the request, never
 * stored. No user agent at all is treated as a script.
 */
const BOT_PATTERN =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|linkedin|embedly|curl|wget|python|httpclient|okhttp|java\//i;

export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || BOT_PATTERN.test(userAgent);
}

export interface CardScanInput {
  cardId: string;
  source: CardScanSource;
  /** A hash telling visitors apart (never the IP itself); null when unknown. */
  visitor: string | null;
}

export interface ScanRecorderDeps {
  analyticsOn(): Promise<boolean>;
  save(cardId: string, source: CardScanSource): Promise<void>;
  /** Deletes the scans older than `cutoff`; returns how many. */
  purgeBefore(cutoff: Date): Promise<number>;
  now(): Date;
  logError: LogError;
}

export interface ScanRecorderOptions {
  /** Visitors remembered for de-duplication; the oldest are forgotten first. */
  maxVisitors?: number;
}

const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** A visitor opening the same card from the same source again within this counts once. */
const REPEAT_WINDOW_MS = 30 * 60 * 1000;
const MAX_VISITORS = 10_000;

/** Remembers recent (visitor, card, source) openings, in memory and bounded. */
function createRepeatFilter(
  maxVisitors: number,
): (scan: CardScanInput, now: number) => boolean {
  const seenUntil = new Map<string, number>();
  return (scan: CardScanInput, now: number): boolean => {
    if (scan.visitor === null) return false;
    const key = `${scan.visitor}:${scan.cardId}:${scan.source}`;
    const until = seenUntil.get(key);
    if (until !== undefined && until > now) return true;
    seenUntil.delete(key);
    seenUntil.set(key, now + REPEAT_WINDOW_MS);
    // Maps keep insertion order: the first key is the oldest.
    while (seenUntil.size > maxVisitors) {
      const oldest = seenUntil.keys().next().value;
      if (oldest === undefined) break;
      seenUntil.delete(oldest);
    }
    return false;
  };
}

/**
 * Records scans while `cards.scanAnalytics` is on, once per visitor, card and
 * source every 30 minutes. Purges expired scans at most once a day per server
 * instance (there is no scheduler), whether counting is on or off. Never
 * throws: counting must not break the card page.
 */
export function createScanRecorder(
  deps: ScanRecorderDeps,
  options: ScanRecorderOptions = {},
): (scan: CardScanInput) => Promise<void> {
  const isRepeat = createRepeatFilter(options.maxVisitors ?? MAX_VISITORS);
  let lastPurgeAt: number | null = null;

  async function purgeIfDue(now: Date): Promise<void> {
    if (lastPurgeAt !== null && now.getTime() - lastPurgeAt < PURGE_INTERVAL_MS) return;
    lastPurgeAt = now.getTime();
    try {
      await deps.purgeBefore(scanRetentionCutoff(now));
    } catch (error: unknown) {
      deps.logError("cards.scan_purge_failed", error, {});
    }
  }

  return async (scan) => {
    const now = deps.now();
    try {
      if (!(await deps.analyticsOn())) return;
      if (isRepeat(scan, now.getTime())) return;
      await deps.save(scan.cardId, scan.source);
    } catch (error: unknown) {
      deps.logError("cards.scan_record_failed", error, { cardId: scan.cardId });
    } finally {
      await purgeIfDue(now);
    }
  };
}
