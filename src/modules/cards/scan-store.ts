import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { getBooleanSetting } from "@/modules/settings/service";
import { createScanRecorder } from "./scans";

/**
 * Counts an opening of a public card (see `scans.ts`). One recorder per server
 * instance, so the daily purge of expired scans runs once a day per instance.
 */
export const recordCardScan = createScanRecorder({
  analyticsOn: () => getBooleanSetting("cards.scanAnalytics"),
  save: async (cardId, source) => {
    await db.cardScan.create({ data: { cardId, source } });
  },
  purgeBefore: async (cutoff) => {
    const { count } = await db.cardScan.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    if (count > 0) logger.info("cards.scans_purged", { count });
    return count;
  },
  now: () => new Date(),
  logError: (message, error, context) => logger.error(message, error, context),
});
