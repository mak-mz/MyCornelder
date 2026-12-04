import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@/generated/prisma/client";
import type { LogError } from "../public-routes";

/**
 * Which cards a change reaches, and the loop that brings their wallet passes
 * in line. Kept free of I/O so it is tested on its own; `wallet-sync.ts` wires
 * it to the database and `after()`.
 */

/** The cards a change reaches: these people, a department's people, a template's cards. */
export type WalletScope =
  | { userIds: readonly string[] }
  | { emails: readonly string[] }
  | { departmentId: string }
  | { templateId: string };

/** Cards with a pass to keep up to date: saved to Google, or on an iPhone. */
const IN_A_WALLET: Prisma.BusinessCardWhereInput = {
  OR: [{ googleObjectId: { not: null } }, { registrations: { some: {} } }],
};

function scopeWhere(scope: WalletScope): Prisma.BusinessCardWhereInput {
  if ("userIds" in scope) return { userId: { in: [...scope.userIds] } };
  if ("emails" in scope) return { user: { email: { in: [...scope.emails] } } };
  if ("departmentId" in scope) {
    return { user: { profile: { departmentId: scope.departmentId } } };
  }
  return { templateId: scope.templateId };
}

export function walletScopeWhere(scope: WalletScope): Prisma.BusinessCardWhereInput {
  return { AND: [scopeWhere(scope), IN_A_WALLET] };
}

/** True when the scope names nobody, so there is nothing to look up. */
export function isEmptyScope(scope: WalletScope): boolean {
  if ("userIds" in scope) return scope.userIds.length === 0;
  if ("emails" in scope) return scope.emails.length === 0;
  return false;
}

/** One wallet's sync for a batch: `close` ends whatever the batch opened. */
export interface WalletSyncer {
  sync(cardId: string): Promise<unknown>;
  close(): void;
}

/** Cards synced at once: enough to finish a big batch in time, few enough for the APIs. */
const SYNC_CONCURRENCY = 4;

async function syncCard(
  cardId: string,
  syncers: readonly WalletSyncer[],
  logError: LogError,
): Promise<void> {
  for (const syncer of syncers) {
    try {
      await syncer.sync(cardId);
    } catch (error: unknown) {
      logError("cards.wallet_sync_failed", error, { cardId });
    }
  }
}

/**
 * Runs each card through each wallet, a few cards at a time, never throwing:
 * failures are logged and retried on the next change or from the admin
 * "Re-sync" button. Returns the number of cards looked at.
 */
export async function runWalletSync(
  cardIds: () => Promise<readonly string[]>,
  syncers: readonly WalletSyncer[],
  logError: LogError,
): Promise<number> {
  try {
    const ids = await cardIds();
    for (let start = 0; start < ids.length; start += SYNC_CONCURRENCY) {
      const batch = ids.slice(start, start + SYNC_CONCURRENCY);
      await Promise.all(batch.map((cardId) => syncCard(cardId, syncers, logError)));
    }
    return ids.length;
  } catch (error: unknown) {
    logError("cards.wallet_sync_lookup_failed", error, {});
    return 0;
  } finally {
    for (const syncer of syncers) syncer.close();
  }
}

/** What a template gives the cards on it; its name, default and assignment do not show. */
export interface TemplateCardContent {
  brand: unknown;
  fields: unknown;
  wallet: unknown;
  qr: unknown;
}

/** True when a template save changed what its cards show (the stored row may be gone: null). */
export function templateContentChanged(
  before: TemplateCardContent | null,
  after: TemplateCardContent,
): boolean {
  if (!before) return true;
  return (["brand", "fields", "wallet", "qr"] as const).some(
    (key) => !isDeepStrictEqual(before[key], after[key]),
  );
}
