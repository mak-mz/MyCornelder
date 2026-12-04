import "server-only";
import { after } from "next/server";
import { logger } from "@/lib/logger";
import { findWalletCardIdForUser } from "../queries";
import { prepareAppleSync } from "./apple-deps";
import { prepareGoogleSync } from "./google-deps";

/**
 * After a change is saved, brings the wallet passes of the cards it touched in
 * line: Google passes are rewritten, iPhones holding an Apple pass are told to
 * fetch it again. Call only once the change is saved: `after` runs even when
 * the action fails. Never throws, so the change itself always stands.
 */

async function scheduleSync(cardIds: () => Promise<readonly string[]>): Promise<void> {
  try {
    const syncs = [await prepareGoogleSync(), prepareAppleSync()].filter(
      (sync): sync is (cardId: string) => Promise<unknown> => sync !== null,
    );
    if (syncs.length === 0) return;
    after(async () => {
      try {
        for (const cardId of await cardIds()) {
          for (const sync of syncs) await sync(cardId);
        }
      } catch (error: unknown) {
        // Each sync logs its own failures; this catches the card lookup.
        logger.error("cards.wallet_sync_failed", error);
      }
    });
  } catch (error: unknown) {
    // The next change retries.
    logger.error("cards.wallet_sync_schedule_failed", error);
  }
}

/** Syncs these cards' passes; cards in no wallet cost a read or two each. */
export function scheduleWalletSync(...cardIds: string[]): Promise<void> {
  return cardIds.length === 0 ? Promise.resolve() : scheduleSync(async () => cardIds);
}

/**
 * Syncs the passes of this person's card, after a change to them rather than
 * to the card: deactivation or deletion hides it; a profile edit (name, title,
 * phone, privacy choices) shows on it.
 */
export function scheduleWalletSyncForUser(userId: string): Promise<void> {
  return scheduleSync(async () => {
    const cardId = await findWalletCardIdForUser(userId);
    return cardId ? [cardId] : [];
  });
}
