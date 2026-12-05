import type { Locale } from "@/i18n/request";
import type { LogError } from "../public-routes";
import { type CardRecord, toPublicCard } from "../view";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { walletSchema } from "../schemas";
import { buildExpiredObject, buildGenericObject, googleWalletIds } from "./google";
import type { GoogleWalletClient } from "./google-client";
import { type GoogleWalletConfig, passLinks } from "./google-route";

/**
 * Brings a card's Google Wallet pass in line with the card after a change:
 * a published card's pass is replaced with its current content; a hidden one
 * (suspended, revoked, reissued, consent withdrawn) moves to "Expired passes".
 * Runs after the response (`after()`), so it never fails the change itself.
 */

export interface GoogleSyncCard {
  record: CardRecord;
  /** Set once the holder added the card to Google Wallet. */
  googleObjectId: string | null;
  /** The holder's language, as on the pass they saved. */
  locale: Locale;
}

export interface GoogleSyncDeps {
  config: GoogleWalletConfig | null;
  client: Pick<GoogleWalletClient, "upsertObject">;
  findCard(cardId: string): Promise<GoogleSyncCard | null>;
  baseUrl: string;
  logError: LogError;
}

export type GoogleSyncResult = "skipped" | "updated" | "expired" | "failed";

export async function syncGoogleCard(
  cardId: string,
  deps: GoogleSyncDeps,
): Promise<GoogleSyncResult> {
  if (!deps.config) return "skipped";
  try {
    const found = await deps.findCard(cardId);
    if (!found?.googleObjectId) return "skipped";
    const { record, googleObjectId, locale } = found;
    const { classId } = googleWalletIds(deps.config.issuerId, record.id);
    const ids = { classId, objectId: googleObjectId };
    const card = toPublicCard(record, locale);
    if (!card) {
      // Replaced whole, so nothing personal stays on the expired pass.
      const stored = walletSchema.safeParse(record.template.wallet);
      const wallet = stored.success ? stored.data : DEFAULT_CARD_TEMPLATE.wallet;
      await deps.client.upsertObject(buildExpiredObject({ ids, wallet, locale }));
      return "expired";
    }
    await deps.client.upsertObject(
      buildGenericObject({
        ids,
        card,
        locale,
        ...passLinks(deps.baseUrl, record.slug),
      }),
    );
    return "updated";
  } catch (error: unknown) {
    deps.logError("cards.google_wallet_sync_failed", error, { cardId });
    return "failed";
  }
}
