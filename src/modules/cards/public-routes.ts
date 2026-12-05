import type { Locale } from "@/i18n/request";
import { type QrInput, cardUrl } from "./qr";
import type { CardQr } from "./schemas";
import { isCardSlug } from "./slug";
import { DEFAULT_VCARD_VERSION, buildVCard, vcardFileName } from "./vcard";
import type { PublicCard } from "./view";

/**
 * Request handlers behind the card routes, with their I/O passed in so they can
 * be tested without a database or a session. The route files only wire them up.
 *
 * Every refusal of a public route looks the same (status, headers, body), so a
 * visitor cannot tell an unknown slug from a withdrawn or switched-off card.
 */

const CARD_LOCALES: readonly Locale[] = ["pt", "en"];
const DEFAULT_CARD_LOCALE: Locale = "pt";
const RETRY_AFTER_SECONDS = 60;
const QR_PNG_SIZE = 1024;

export const NOINDEX = "noindex, nofollow";

/** Logs a failure with what is needed to find it again; never with card data. */
export type LogError = (
  message: string,
  error: unknown,
  context: Record<string, unknown>,
) => void;

export interface StoredPhotoData {
  data: Uint8Array;
  mimeType: string;
}

export interface PublicCardDeps {
  isEnabled(): Promise<boolean>;
  /** The card if it is publicly visible, else null. */
  findCard(slug: string, locale: Locale): Promise<PublicCard | null>;
  findPhoto(userId: string): Promise<StoredPhotoData | null>;
  toJpegBase64(data: Uint8Array): Promise<string | null>;
  /** Rate limit: false once this client has made too many requests. */
  allow(request: Request): boolean;
  baseUrl: string;
  organisation: string;
  logError: LogError;
}

/** `en` picks English; anything else, or nothing, is Portuguese. */
export function parseCardLocale(lang: string | null | undefined): Locale {
  return CARD_LOCALES.find((locale) => locale === lang) ?? DEFAULT_CARD_LOCALE;
}

/** The card's language from `?lang=`. */
export function cardLocale(url: URL): Locale {
  return parseCardLocale(url.searchParams.get("lang"));
}

function notFound(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": NOINDEX,
    },
  });
}

function serverError(): Response {
  return new Response("Something went wrong", {
    status: 500,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function tooManyRequests(): Response {
  return new Response("Too many requests", {
    status: 429,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": String(RETRY_AFTER_SECONDS),
    },
  });
}

async function visibleCard(
  request: Request,
  slug: string,
  deps: PublicCardDeps,
): Promise<PublicCard | Response> {
  if (!deps.allow(request)) return tooManyRequests();
  if (!isCardSlug(slug) || !(await deps.isEnabled())) return notFound();
  const card = await deps.findCard(slug, cardLocale(new URL(request.url)));
  return card ?? notFound();
}

function displayName(card: PublicCard): string {
  const field = card.fields.find((item) => item.source === "profile.displayName");
  return field?.value ?? `${card.names.firstName} ${card.names.lastName}`;
}

async function vcardPhoto(
  card: PublicCard,
  deps: PublicCardDeps,
): Promise<{ jpegBase64: string } | undefined> {
  if (!card.photoKey) return undefined;
  const photo = await deps.findPhoto(card.ownerId);
  const jpegBase64 = photo ? await deps.toJpegBase64(photo.data) : null;
  return jpegBase64 ? { jpegBase64 } : undefined;
}

/** `/c/[slug]/vcard`: the contact as a .vcf download. */
export async function vcardResponse(
  request: Request,
  slug: string,
  deps: PublicCardDeps,
): Promise<Response> {
  const card = await visibleCard(request, slug, deps);
  if (card instanceof Response) return card;
  try {
    return await vcardFile(card, deps);
  } catch (error: unknown) {
    deps.logError("cards.vcard_failed", error, { slug: card.slug });
    return serverError();
  }
}

async function vcardFile(card: PublicCard, deps: PublicCardDeps): Promise<Response> {
  const body = buildVCard(
    {
      id: card.id,
      names: card.names,
      fields: card.fields,
      privacy: card.privacy,
      organisation: deps.organisation,
      cardUrl: cardUrl(deps.baseUrl, card.slug),
      revision: card.revision,
      photo: await vcardPhoto(card, deps),
    },
    DEFAULT_VCARD_VERSION,
  );
  return new Response(body, {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${vcardFileName(displayName(card))}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": NOINDEX,
    },
  });
}

/** `/c/[slug]/photo`: the holder's photo, only while the card is visible. */
export async function photoResponse(
  request: Request,
  slug: string,
  deps: PublicCardDeps,
): Promise<Response> {
  const card = await visibleCard(request, slug, deps);
  if (card instanceof Response) return card;
  const photo = card.photoKey ? await deps.findPhoto(card.ownerId) : null;
  if (!photo) return notFound();

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      // Browsers may keep it but must ask again before reuse, so a withdrawn
      // card's photo stops showing at once.
      "Cache-Control": "private, no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": NOINDEX,
    },
  });
}

export type QrFormat = "svg" | "png";

export interface CardForQrView {
  ownerId: string | null;
  slug: string;
  qr: CardQr;
}

export interface QrDeps {
  isEnabled(): Promise<boolean>;
  currentUser(): Promise<{ userId: string; canIssue: boolean } | null>;
  /** Any card with this slug, whatever its status. */
  findCardForQr(slug: string): Promise<CardForQrView | null>;
  logo(): Promise<Uint8Array | null>;
  render: {
    svg(input: QrInput): Promise<string>;
    png(input: QrInput, size: number): Promise<Buffer>;
  };
  baseUrl: string;
  logError: LogError;
}

/**
 * `/api/cards/[slug]/qr.svg|png`: for the holder and for card issuers. Other
 * employees get the same 404 as for an unknown slug.
 */
export async function qrResponse(
  slug: string,
  format: QrFormat,
  deps: QrDeps,
): Promise<Response> {
  if (!isCardSlug(slug) || !(await deps.isEnabled())) return notFound();
  const user = await deps.currentUser();
  if (!user)
    return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });

  const card = await deps.findCardForQr(slug);
  if (!card || (!user.canIssue && card.ownerId !== user.userId)) return notFound();

  try {
    return await qrFile(card, format, deps);
  } catch (error: unknown) {
    deps.logError("cards.qr_failed", error, { slug: card.slug });
    return serverError();
  }
}

async function qrFile(
  card: CardForQrView,
  format: QrFormat,
  deps: QrDeps,
): Promise<Response> {
  const logo = card.qr.withLogo ? await deps.logo() : null;
  const input: QrInput = {
    url: cardUrl(deps.baseUrl, card.slug, "qr"),
    qr: card.qr,
    ...(logo ? { logo: { png: logo } } : {}),
  };
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename="${card.slug}-qr.${format}"`,
  };
  if (format === "svg") {
    return new Response(await deps.render.svg(input), {
      headers: { ...headers, "Content-Type": "image/svg+xml" },
    });
  }
  const png = await deps.render.png(input, QR_PNG_SIZE);
  return new Response(new Uint8Array(png), {
    headers: { ...headers, "Content-Type": "image/png" },
  });
}
