import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getCurrentUser } from "@/lib/auth/principal";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getProfilePhoto } from "@/modules/photos/service";
import {
  findApplePushTokens,
  findOwnWalletCard,
  findUpdatedAppleSerials,
  findWalletCardBySerial,
  forgetApplePushTokens,
  registerAppleDevice,
  touchCard,
  unregisterAppleDevice,
} from "../queries";
import type { LogError } from "../public-routes";
import { allowPublicCardRequest, cardsBaseUrl, cardsEnabled } from "../route-deps";
import {
  type ApplePassCard,
  type ApplePassSettings,
  type PassArtwork,
  renderApplePass,
} from "./apple-pass";
import {
  APNS_ORIGIN,
  connectApns,
  notifyAppleDevices,
  sharedApnsConnection,
} from "./apple-push";
import type { AppleDownloadDeps } from "./apple-route";
import type { AppleServiceDeps } from "./apple-service";
import type { WalletSyncer } from "./sync-runner";

/** Wires the Apple Wallet handlers to the environment, session and database. */

const BRAND_DIR = path.join(process.cwd(), "public", "brand");
const PEM_START = "-----BEGIN ";

let warnedBadPem = false;

function decodePem(name: string, base64: string): string | null {
  const pem = Buffer.from(base64, "base64").toString("utf8");
  if (pem.includes(PEM_START)) return pem;
  if (!warnedBadPem) {
    logger.error("cards.apple_wallet_bad_pem", new Error(`${name} is not a base64 PEM`));
    warnedBadPem = true;
  }
  return null;
}

/** Everything needed to sign passes, or null while any of it is unset or unusable. */
export function applePassSettings(): ApplePassSettings | null {
  const env = getEnv();
  const { APPLE_PASS_TYPE_ID: passTypeId, APPLE_TEAM_ID: teamId } = env;
  const secret = env.CARDS_PASS_TOKEN_SECRET;
  const {
    APPLE_PASS_CERT_PEM: cert,
    APPLE_PASS_KEY_PEM: key,
    APPLE_WWDR_CERT_PEM: wwdr,
  } = env;
  if (!passTypeId || !teamId || !secret || !cert || !key || !wwdr) return null;
  const signerCertPem = decodePem("APPLE_PASS_CERT_PEM", cert);
  const signerKeyPem = decodePem("APPLE_PASS_KEY_PEM", key);
  const wwdrCertPem = decodePem("APPLE_WWDR_CERT_PEM", wwdr);
  if (!signerCertPem || !signerKeyPem || !wwdrCertPem) return null;
  return {
    config: { passTypeId, teamId },
    certificates: {
      signerCertPem,
      signerKeyPem,
      wwdrCertPem,
      ...(env.APPLE_PASS_KEY_PASSPHRASE
        ? { signerKeyPassphrase: env.APPLE_PASS_KEY_PASSPHRASE }
        : {}),
    },
    tokenSecret: secret,
  };
}

/** Shown on "My card" only when passes can actually be made. */
export const appleWalletAvailable = (): boolean => applePassSettings() !== null;

let artworkCache: Promise<PassArtwork> | null = null;

/** The brand pictures, read once. */
function artwork(): Promise<PassArtwork> {
  artworkCache ??= Promise.all(
    ["icon.png", "logo-white.png", "logo.png"].map((file) =>
      readFile(path.join(BRAND_DIR, file)),
    ),
  ).then(([icon, lightLogo, darkLogo]) => ({ icon, lightLogo, darkLogo }));
  // A failed read is retried next time rather than cached.
  artworkCache.catch(() => (artworkCache = null));
  return artworkCache;
}

const logError: LogError = (message, error, context) =>
  logger.error(message, error, context);

/** The app's own origin, where Wallet calls back: AUTH_URL, else the request's. */
function appOrigin(requestOrigin: string): string {
  const appUrl = getEnv().AUTH_URL;
  return appUrl ? new URL(appUrl).origin : requestOrigin;
}

function passRenderer(
  settings: ApplePassSettings,
  requestOrigin: string,
): (card: ApplePassCard) => Promise<Buffer> {
  return async (card) =>
    renderApplePass(card, {
      settings,
      baseUrl: cardsBaseUrl(requestOrigin),
      webServiceUrl: `${appOrigin(requestOrigin)}/api/wallet/apple`,
      artwork: await artwork(),
      findPhoto: getProfilePhoto,
      now: () => new Date(),
    });
}

const unconfigured = async (): Promise<never> => {
  throw new Error("Apple Wallet is not configured.");
};

export function appleDownloadDeps(request: Request): AppleDownloadDeps {
  const settings = applePassSettings();
  const origin = new URL(request.url).origin;
  return {
    settings,
    isEnabled: cardsEnabled,
    crossSite: request.headers.get("sec-fetch-site") === "cross-site",
    currentUserId: async () => (await getCurrentUser())?.id ?? null,
    findOwnCard: findOwnWalletCard,
    renderPass: settings ? passRenderer(settings, origin) : unconfigured,
    logError,
  };
}

export function appleServiceDeps(request: Request): AppleServiceDeps {
  const settings = applePassSettings();
  const origin = new URL(request.url).origin;
  return {
    settings,
    findCardBySerial: findWalletCardBySerial,
    register: registerAppleDevice,
    unregister: unregisterAppleDevice,
    updatedSerials: findUpdatedAppleSerials,
    renderPass: settings ? passRenderer(settings, origin) : unconfigured,
    allow: (incoming) => allowPublicCardRequest(incoming.headers),
    logWarn: (message, context) => logger.warn(message, context),
    logError,
  };
}

/**
 * Pushes each card's change to the iPhones holding it, over one APNs
 * connection for the whole batch; null while Apple Wallet is off.
 */
export function prepareAppleSync(): WalletSyncer | null {
  const settings = applePassSettings();
  if (!settings) return null;
  const { signerCertPem, signerKeyPem, signerKeyPassphrase } = settings.certificates;
  const connection = sharedApnsConnection(() =>
    connectApns({
      origin: APNS_ORIGIN,
      topic: settings.config.passTypeId,
      tls: { cert: signerCertPem, key: signerKeyPem, passphrase: signerKeyPassphrase },
    }),
  );
  return {
    sync: (cardId) =>
      notifyAppleDevices(cardId, {
        pushTokens: findApplePushTokens,
        touch: touchCard,
        connection,
        forget: forgetApplePushTokens,
        logError,
      }),
    close: () => connection.close(),
  };
}
