import "server-only";
import { after } from "next/server";
import { getLocale } from "next-intl/server";
import type { Locale } from "@/i18n/request";
import { getCurrentUser } from "@/lib/auth/principal";
import { getEnv } from "@/lib/env";
import { signRs256Jwt } from "@/lib/jwt";
import { logger } from "@/lib/logger";
import {
  findCardForWalletSync,
  findOwnCardRecord,
  findWalletCardIdForUser,
  rememberGoogleObject,
} from "../queries";
import { cardsBaseUrl, cardsEnabled, pageCardsBaseUrl } from "../route-deps";
import { parseServiceAccount } from "./google";
import { type GoogleWalletClient, createGoogleWalletClient } from "./google-client";
import type { GoogleSaveDeps, GoogleWalletConfig } from "./google-route";
import { type GoogleSyncDeps, syncGoogleCard } from "./google-sync";

/** Wires the Google Wallet handlers to the environment, session and database. */

let warnedBadAccount = false;

/** The issuer and service account, or null while either is unset or unusable. */
export function googleWalletConfig(): GoogleWalletConfig | null {
  const env = getEnv();
  const issuerId = env.GOOGLE_WALLET_ISSUER_ID;
  const key = env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON;
  if (!issuerId || !key) return null;
  const account = parseServiceAccount(key);
  if (!account) {
    if (!warnedBadAccount) {
      logger.error(
        "cards.google_wallet_bad_service_account",
        new Error("Unreadable key"),
      );
      warnedBadAccount = true;
    }
    return null;
  }
  return { issuerId, account };
}

/** Shown on "My card" only when passes can actually be made. */
export const googleWalletAvailable = (): boolean => googleWalletConfig() !== null;

let cachedClient: { email: string; client: GoogleWalletClient } | null = null;

/** One client per service account, so its access token is reused across requests. */
function walletClient(config: GoogleWalletConfig): GoogleWalletClient {
  if (cachedClient?.email !== config.account.clientEmail) {
    cachedClient = {
      email: config.account.clientEmail,
      client: createGoogleWalletClient({
        account: config.account,
        fetch: (input, init) => fetch(input, init),
        now: Date.now,
      }),
    };
  }
  return cachedClient.client;
}

const notConfigured = async (): Promise<never> => {
  throw new Error("Google Wallet is not configured.");
};
/** Stands in when there is no configuration; the handlers stop before using it. */
const UNCONFIGURED_CLIENT: GoogleWalletClient = {
  upsertClass: notConfigured,
  upsertObject: notConfigured,
};

const logError = (message: string, error: unknown, context: Record<string, unknown>) =>
  logger.error(message, error, context);

export function googleSaveDeps(request: Request): GoogleSaveDeps {
  const config = googleWalletConfig();
  const origin = new URL(request.url).origin;
  const appUrl = getEnv().AUTH_URL;
  return {
    config,
    isEnabled: cardsEnabled,
    crossSite: request.headers.get("sec-fetch-site") === "cross-site",
    currentUserId: async () => (await getCurrentUser())?.id ?? null,
    findOwnCard: findOwnCardRecord,
    locale: async () => (await getLocale()) as Locale,
    client: config ? walletClient(config) : UNCONFIGURED_CLIENT,
    rememberObject: rememberGoogleObject,
    sign: signRs256Jwt,
    baseUrl: cardsBaseUrl(origin),
    appOrigin: appUrl ? new URL(appUrl).origin : origin,
    now: () => new Date(),
    logError,
  };
}

function syncDeps(config: GoogleWalletConfig, baseUrl: string): GoogleSyncDeps {
  return {
    config,
    client: walletClient(config),
    findCard: findCardForWalletSync,
    baseUrl,
    logError,
  };
}

/**
 * After the response, brings the Google passes of the cards `cardIds()` names
 * in line with them. Call only once the change is saved: `after` runs even
 * when the action fails. Never throws, so the change itself always stands.
 */
async function scheduleSync(cardIds: () => Promise<readonly string[]>): Promise<void> {
  try {
    const config = googleWalletConfig();
    if (!config) return;
    // Read now: request headers are not available inside `after`.
    const baseUrl = await pageCardsBaseUrl();
    after(async () => {
      const deps = syncDeps(config, baseUrl);
      for (const cardId of await cardIds()) await syncGoogleCard(cardId, deps);
    });
  } catch (error: unknown) {
    // The next change retries.
    logger.error("cards.google_wallet_schedule_failed", error);
  }
}

/** Syncs these cards' passes; cards never added to Google Wallet cost one read each. */
export function scheduleGoogleWalletSync(...cardIds: string[]): Promise<void> {
  return cardIds.length === 0 ? Promise.resolve() : scheduleSync(async () => cardIds);
}

/**
 * Syncs the pass of this person's card, after a change to them rather than to
 * the card: deactivation or deletion expires it; a profile edit (name, title,
 * phone, privacy choices) shows on it.
 */
export function scheduleGoogleWalletSyncForUser(userId: string): Promise<void> {
  return scheduleSync(async () => {
    const cardId = await findWalletCardIdForUser(userId);
    return cardId ? [cardId] : [];
  });
}
