import QRCode from "qrcode";
import sharp from "sharp";
import type { CardQr } from "./schemas";
import { isCardSlug } from "./slug";

/**
 * QR codes for a card. The code always encodes the card's permanent URL, never
 * the contact data itself, so a printed code keeps working after the details
 * change and stops working once the card is withdrawn.
 */

export type ScanSource = "qr" | "nfc" | "link" | "wallet";

/** Quiet zone around the code, in modules (the standard asks for 4; 2 scans fine on screens and print). */
const QUIET_ZONE = 2;
/** Share of the code's width the logo may cover; error correction H restores up to 30 % of the code. */
const LOGO_SHARE = 0.22;
/** Light margin around the logo, in modules. */
const LOGO_PADDING = 0.6;
export const MIN_PNG_SIZE = 128;
export const MAX_PNG_SIZE = 2048;
/** Sharp's limit on the density it will rasterise an SVG at. */
const MAX_DENSITY = 2400;
const BASE_DENSITY = 72;

/** `https://cards.cornelder.co.mz/c/ana-machava?s=qr` */
export function cardUrl(baseUrl: string, slug: string, source?: ScanSource): string {
  if (!isCardSlug(slug)) throw new Error("Not a card slug.");
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}/c/${slug}${source ? `?s=${source}` : ""}`;
}

export interface QrInput {
  url: string;
  qr: CardQr;
  /** PNG bytes of the centre logo; used only when `qr.withLogo` is set. */
  logo?: { png: Uint8Array };
}

function viewBoxSize(svg: string): number {
  const match = /viewBox="0 0 (\d+) \1"/.exec(svg);
  if (!match) throw new Error("Unexpected QR SVG output.");
  return Number(match[1]);
}

function logoMarkup(size: number, background: string, png: Uint8Array): string {
  const logo = Math.round(size * LOGO_SHARE);
  const offset = (size - logo) / 2;
  const pad = LOGO_PADDING;
  const data = Buffer.from(png).toString("base64");
  return (
    `<rect x="${offset - pad}" y="${offset - pad}" width="${logo + pad * 2}" ` +
    `height="${logo + pad * 2}" rx="${pad}" fill="${background}"/>` +
    `<image href="data:image/png;base64,${data}" x="${offset}" y="${offset}" ` +
    `width="${logo}" height="${logo}" preserveAspectRatio="xMidYMid meet"/>`
  );
}

export async function renderQrSvg({ url, qr, logo }: QrInput): Promise<string> {
  const svg = await QRCode.toString(url, {
    type: "svg",
    errorCorrectionLevel: qr.errorCorrection,
    margin: QUIET_ZONE,
    color: { dark: qr.foregroundColor, light: qr.backgroundColor },
  });
  if (!qr.withLogo || !logo) return svg;
  const markup = logoMarkup(viewBoxSize(svg), qr.backgroundColor, logo.png);
  return svg.replace(/<\/svg>\s*$/, `${markup}</svg>\n`);
}

/** Square PNG of `size` pixels, drawn from the same SVG so both formats match. */
export async function renderQrPng(input: QrInput, size: number): Promise<Buffer> {
  if (!Number.isInteger(size) || size < MIN_PNG_SIZE || size > MAX_PNG_SIZE) {
    throw new Error(`QR size must be ${MIN_PNG_SIZE}–${MAX_PNG_SIZE} pixels.`);
  }
  const svg = await renderQrSvg(input);
  // Rasterise at (at least) the target size, so the logo stays sharp.
  const density = Math.min(
    MAX_DENSITY,
    Math.ceil((BASE_DENSITY * size) / viewBoxSize(svg)),
  );
  return sharp(Buffer.from(svg), { density })
    .resize(size, size, { kernel: "nearest" })
    .png()
    .toBuffer();
}
