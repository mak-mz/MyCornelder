import type { Locale } from "@/i18n/request";
import type { LogError } from "../public-routes";
import { cardUrl } from "../qr";
import { type CardRecord, toPublicCard } from "../view";
import {
  type ServiceAccount,
  buildGenericClass,
  buildGenericObject,
  googleWalletIds,
  saveJwtClaims,
  saveUrl,
} from "./google";
import type { GoogleWalletClient } from "./google-client";

/**
 * `/api/wallet/google/[slug]`: "Add to Google Wallet" for the holder's own,
 * published card. Creates or refreshes the pass through the API, then sends
 * the browser to Google's save page with a signed link to it. I/O is passed
 * in, as for the public card routes.
 */

export interface GoogleWalletConfig {
  issuerId: string;
  account: ServiceAccount;
}

export interface GoogleSaveDeps {
  /** Null while the issuer id or service account is not set. */
  config: GoogleWalletConfig | null;
  isEnabled(): Promise<boolean>;
  /** `Sec-Fetch-Site: cross-site`: another site sent the browser here. */
  crossSite: boolean;
  currentUserId(): Promise<string | null>;
  findOwnCard(userId: string): Promise<CardRecord | null>;
  /** The holder's language, for the pass's labels. */
  locale(): Promise<Locale>;
  client: Pick<GoogleWalletClient, "upsertClass" | "upsertObject">;
  /** Notes the card's object id, so later changes update the pass. */
  rememberObject(cardId: string, objectId: string): Promise<void>;
  sign(claims: Readonly<Record<string, unknown>>, privateKey: string): string;
  /** Origin of the public card pages, printed in the pass's QR code. */
  baseUrl: string;
  /** Origin of the intranet, allowed to show the save link. */
  appOrigin: string;
  now(): Date;
  logError: LogError;
}

const LOGO_PATH = "/brand/icon.png";

/** The card's public address (as scanned from a wallet) and the logo Google fetches. */
export function passLinks(
  baseUrl: string,
  slug: string,
): { cardUrl: string; logoUrl: string } {
  const base = baseUrl.replace(/\/+$/, "");
  return { cardUrl: cardUrl(base, slug, "wallet"), logoUrl: `${base}${LOGO_PATH}` };
}

function plain(status: number, text: string): Response {
  return new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

function seeOther(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: { location, "cache-control": "no-store" },
  });
}

/** Back to "My card" with a notice (`wallet=unavailable|failed`). */
const backToMyCard = (notice: string): Response =>
  seeOther(`/profile/card?wallet=${notice}`);

export async function googleSaveResponse(
  slug: string,
  deps: GoogleSaveDeps,
): Promise<Response> {
  const { config } = deps;
  if (!config || !(await deps.isEnabled())) return plain(404, "Not found");
  // The save is a link on "My card"; another site must not set it off.
  if (deps.crossSite) return plain(403, "Forbidden");
  const userId = await deps.currentUserId();
  if (!userId) return plain(401, "Sign in first");
  const record = await deps.findOwnCard(userId);
  if (!record || record.slug !== slug) return plain(404, "Not found");

  const locale = await deps.locale();
  const card = toPublicCard(record, locale);
  if (!card) return backToMyCard("unavailable");

  const ids = googleWalletIds(config.issuerId, record.id);
  try {
    await deps.client.upsertClass(buildGenericClass(ids.classId));
    await deps.client.upsertObject(
      buildGenericObject({
        ids,
        card,
        locale,
        ...passLinks(deps.baseUrl, record.slug),
      }),
    );
  } catch (error: unknown) {
    deps.logError("cards.google_wallet_save_failed", error, { cardId: record.id });
    return backToMyCard("failed");
  }
  try {
    await deps.rememberObject(record.id, ids.objectId);
  } catch (error: unknown) {
    // The pass exists at Google; only its later updates wait for the next save.
    deps.logError("cards.google_wallet_remember_failed", error, { cardId: record.id });
  }

  const claims = saveJwtClaims({
    clientEmail: config.account.clientEmail,
    objectId: ids.objectId,
    origins: [deps.appOrigin],
    now: deps.now(),
  });
  return seeOther(saveUrl(deps.sign(claims, config.account.privateKey)));
}
