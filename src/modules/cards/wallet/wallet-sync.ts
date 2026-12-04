import "server-only";
import { after } from "next/server";
import { logger } from "@/lib/logger";
import { findWalletCardIds } from "../queries";
import type { LogError } from "../public-routes";
import { prepareAppleSync } from "./apple-deps";
import { prepareGoogleSync } from "./google-deps";
import {
  type WalletScope,
  type WalletSyncer,
  isEmptyScope,
  runWalletSync,
} from "./sync-runner";

/**
 * After a change is saved, brings the wallet passes of the cards it reached in
 * line: Google passes are rewritten, iPhones holding an Apple pass are told to
 * fetch it again. Call only once the change is saved: `after` runs even when
 * the action fails. Never throws, so the change itself always stands.
 */

const logError: LogError = (message, error, context) =>
  logger.error(message, error, context);

/** False when no wallet is set up, or the sync could not be scheduled. */
async function scheduleSync(cardIds: () => Promise<readonly string[]>): Promise<boolean> {
  try {
    // Prepared now: request headers are gone inside `after`.
    const syncers = [await prepareGoogleSync(), prepareAppleSync()].filter(
      (syncer): syncer is WalletSyncer => syncer !== null,
    );
    if (syncers.length === 0) return false;
    after(async () => {
      const cards = await runWalletSync(cardIds, syncers, logError);
      if (cards > 0) logger.info("cards.wallet_sync_done", { cards });
    });
    return true;
  } catch (error: unknown) {
    // The next change retries.
    logger.error("cards.wallet_sync_schedule_failed", error);
    return false;
  }
}

/** Syncs these cards' passes; true once scheduled. */
export function scheduleWalletSync(...cardIds: string[]): Promise<boolean> {
  return cardIds.length === 0
    ? Promise.resolve(false)
    : scheduleSync(async () => cardIds);
}

/**
 * Syncs the passes of every wallet card the change reached: people (after an
 * edit, photo, deactivation or import), a department (renamed), a template
 * (saved). Only cards in a wallet are looked at.
 */
export function scheduleWalletSyncFor(scope: WalletScope): Promise<boolean> {
  return isEmptyScope(scope)
    ? Promise.resolve(false)
    : scheduleSync(() => findWalletCardIds(scope));
}

/**
 * Syncs the passes of this person's card, after a change to them rather than
 * to the card: deactivation or deletion hides it; a profile edit (name, title,
 * phone, privacy choices) shows on it.
 */
export function scheduleWalletSyncForUser(userId: string): Promise<boolean> {
  return scheduleWalletSyncFor({ userIds: [userId] });
}

/**
 * The wallet cards a change is about to reach, read before the change (a
 * delete) would hide them. Never throws: an empty list skips the sync, never
 * the change.
 */
export async function walletCardIdsBefore(scope: WalletScope): Promise<string[]> {
  try {
    return await findWalletCardIds(scope);
  } catch (error: unknown) {
    logger.error("cards.wallet_sync_lookup_failed", error);
    return [];
  }
}
