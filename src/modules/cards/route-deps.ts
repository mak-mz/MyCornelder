import "server-only";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/principal";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { createRateLimiter } from "@/lib/rate-limit";
import { can } from "@/modules/authorization/policy";
import { getProfilePhoto } from "@/modules/photos/service";
import { getBooleanSetting } from "@/modules/settings/service";
import { clientIp } from "./client-ip";
import { CARD_ORGANISATION } from "./defaults";
import { photoToJpegBase64 } from "./photo-jpeg";
import type { LogError, PublicCardDeps, QrDeps } from "./public-routes";
import { findCardForQr, findPublicCard } from "./queries";
import { renderQrPng, renderQrSvg } from "./qr";

/** Wires the card route handlers to the database, settings and session. */

const PUBLIC_REQUESTS_PER_MINUTE = 60;
const ONE_MINUTE_MS = 60_000;
const LOGO_PATH = path.join(process.cwd(), "public", "brand", "icon.png");

/** One budget per client across the page, vCard and photo. */
const publicLimiter = createRateLimiter({
  limit: PUBLIC_REQUESTS_PER_MINUTE,
  windowMs: ONE_MINUTE_MS,
});

/**
 * A hash telling clients apart, so their IPs are never held in memory as
 * such; null without an IP (no proxy in front).
 */
export function clientKey(headers: Headers): string | null {
  const ip = clientIp(headers);
  return ip ? createHash("sha256").update(ip).digest("base64url").slice(0, 22) : null;
}

/**
 * False once this client has used up its public card budget for the minute.
 * Without an IP there is nothing to tell clients apart by, and one shared
 * budget would lock every visitor out at once, so the limit is skipped.
 */
export function allowPublicCardRequest(headers: Headers): boolean {
  const key = clientKey(headers);
  return key === null || publicLimiter.check(key).allowed;
}

/**
 * Origin printed in QR codes and vCards: the configured one, else the app's
 * own (AUTH_URL), and only as a last resort the request's, which a Host
 * header can influence.
 */
export function cardsBaseUrl(requestOrigin: string): string {
  const env = getEnv();
  return env.CARDS_PUBLIC_BASE_URL ?? env.AUTH_URL ?? requestOrigin;
}

const logError: LogError = (message, error, context) =>
  logger.error(message, error, context);

/**
 * `cardsBaseUrl` for a page, where there is no Request: the origin comes
 * from the request headers, used only when no base URL is configured.
 */
export async function pageCardsBaseUrl(): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const proto = list.get("x-forwarded-proto") ?? "http";
  return cardsBaseUrl(`${proto}://${host}`);
}

export const cardsEnabled = (): Promise<boolean> => getBooleanSetting("cards.enabled");

export function publicCardDeps(request: Request): PublicCardDeps {
  return {
    isEnabled: cardsEnabled,
    findCard: findPublicCard,
    findPhoto: getProfilePhoto,
    toJpegBase64: photoToJpegBase64,
    allow: (incoming) => allowPublicCardRequest(incoming.headers),
    baseUrl: cardsBaseUrl(new URL(request.url).origin),
    organisation: CARD_ORGANISATION,
    logError,
  };
}

let logoBytes: Promise<Uint8Array | null> | undefined;

/** The centre logo; read once. A missing file draws the code without one. */
function loadLogo(): Promise<Uint8Array | null> {
  logoBytes ??= readFile(LOGO_PATH).then(
    (data) => new Uint8Array(data),
    (error: unknown) => {
      logger.error("cards.qr_logo_missing", error, { path: LOGO_PATH });
      logoBytes = undefined;
      return null;
    },
  );
  return logoBytes;
}

export function qrDeps(request: Request): QrDeps {
  return {
    isEnabled: cardsEnabled,
    currentUser: async () => {
      const user = await getCurrentUser();
      return user
        ? { userId: user.id, canIssue: can(user.principal, "cards:issue") }
        : null;
    },
    findCardForQr,
    logo: loadLogo,
    render: { svg: renderQrSvg, png: renderQrPng },
    baseUrl: cardsBaseUrl(new URL(request.url).origin),
    logError,
  };
}
