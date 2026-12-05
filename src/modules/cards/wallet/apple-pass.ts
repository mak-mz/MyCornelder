import { createHmac, timingSafeEqual } from "node:crypto";
import type { Locale } from "@/i18n/request";
import { readableTextOn } from "../colour";
import { CARD_ORGANISATION, DEFAULT_CARD_TEMPLATE } from "../defaults";
import { walletSchema } from "../schemas";
import { type CardRecord, type PublicCard, toPublicCard } from "../view";
import { type ApplePassConfig, buildPassJson, voidedPassJson } from "./apple";
import { passImages } from "./apple-images";
import { type PassCertificates, buildPkpass } from "./apple-sign";
import { passLinks } from "./google-route";

/**
 * One card's `.pkpass`: the published card, or a voided stub once the card
 * is hidden. Shared by the download route and Wallet's update requests.
 */

export interface ApplePassSettings {
  config: ApplePassConfig;
  certificates: PassCertificates;
  /** Derives each pass's authentication token (`applePassAuthToken`). */
  tokenSecret: string;
}

export interface ApplePassCard {
  id: string;
  /** `BusinessCard.appleSerial`: the pass's serial number for life. */
  appleSerial: string;
  record: CardRecord;
  /** The holder's language, so pushed updates read like the pass they added. */
  locale: Locale;
}

export interface PassArtwork {
  icon: Buffer;
  /** White logo, for dark pass backgrounds. */
  lightLogo: Buffer;
  /** Full-colour logo, for light pass backgrounds. */
  darkLogo: Buffer;
}

export interface RenderPassDeps {
  settings: ApplePassSettings;
  /** Origin of the public card pages, printed in the QR code. */
  baseUrl: string;
  /** `…/api/wallet/apple`; Wallet only calls it over HTTPS. */
  webServiceUrl: string;
  artwork: PassArtwork;
  findPhoto(userId: string): Promise<{ data: Uint8Array } | null>;
  now(): Date;
}

const AUTH_SCHEME = "ApplePass ";
const WHITE = "#FFFFFF";

/** The token Wallet sends back for this pass; derived, so nothing is stored. */
export function applePassAuthToken(serial: string, secret: string): string {
  return createHmac("sha256", secret).update(`apple-pass:${serial}`).digest("base64url");
}

/** True when `Authorization` carries this pass's own token. */
export function isPassAuthorised(
  serial: string,
  authorization: string | null,
  secret: string,
): boolean {
  if (!authorization?.startsWith(AUTH_SCHEME)) return false;
  const given = Buffer.from(authorization.slice(AUTH_SCHEME.length));
  const expected = Buffer.from(applePassAuthToken(serial, secret));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function thumbnail(card: PublicCard, deps: RenderPassDeps): Promise<Buffer | null> {
  if (!card.photoKey) return null;
  const photo = await deps.findPhoto(card.ownerId);
  return photo ? Buffer.from(photo.data) : null;
}

function storedWallet(record: CardRecord) {
  const parsed = walletSchema.safeParse(record.template.wallet);
  return parsed.success ? parsed.data : DEFAULT_CARD_TEMPLATE.wallet;
}

export async function renderApplePass(
  passCard: ApplePassCard,
  deps: RenderPassDeps,
): Promise<Buffer> {
  const { settings, artwork } = deps;
  const { record, appleSerial: serial, locale } = passCard;
  const base = {
    config: settings.config,
    serial,
    locale,
    organisation: CARD_ORGANISATION,
    webService: {
      url: deps.webServiceUrl,
      token: applePassAuthToken(serial, settings.tokenSecret),
    },
  };
  const card = toPublicCard(record, locale);
  const wallet = card?.wallet ?? storedWallet(record);
  const passJson = card
    ? buildPassJson({
        ...base,
        card,
        cardUrl: passLinks(deps.baseUrl, record.slug).cardUrl,
      })
    : voidedPassJson({ ...base, wallet });
  const onDark = readableTextOn(wallet.apple.backgroundColor) === WHITE;
  const images = await passImages({
    icon: artwork.icon,
    logo: onDark ? artwork.lightLogo : artwork.darkLogo,
    thumbnail: card ? await thumbnail(card, deps) : null,
  });
  return buildPkpass(
    { "pass.json": Buffer.from(JSON.stringify(passJson)), ...images },
    settings.certificates,
    deps.now(),
  );
}
