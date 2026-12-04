import sharp from "sharp";
import { errorMessage, logger } from "@/lib/logger";

/**
 * The vCard photo. Profile photos are stored as WebP (ADR-016), which many
 * address books cannot read, so the vCard gets a square JPEG instead. Each
 * attempt is smaller than the last until the photo fits the vCard limit.
 */

/** Same cap as `buildVCard` accepts: about 150 KB of JPEG. */
const MAX_BASE64_LENGTH = 200_000;
const ATTEMPTS: readonly { size: number; quality: number }[] = [
  { size: 400, quality: 80 },
  { size: 400, quality: 65 },
  { size: 300, quality: 60 },
  { size: 240, quality: 50 },
];

async function encode(data: Uint8Array, size: number, quality: number): Promise<string> {
  const jpeg = await sharp(data)
    .rotate()
    .resize(size, size, { fit: "cover", position: "attention" })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
  return jpeg.toString("base64");
}

/** Base64 JPEG for the vCard, or null if the photo cannot be read or made small enough. */
export async function photoToJpegBase64(data: Uint8Array): Promise<string | null> {
  try {
    for (const { size, quality } of ATTEMPTS) {
      const base64 = await encode(data, size, quality);
      if (base64.length <= MAX_BASE64_LENGTH) return base64;
    }
    logger.warn("cards.vcard_photo_too_large");
    return null;
  } catch (error: unknown) {
    // A broken photo must not stop the contact download: it goes out without one.
    logger.warn("cards.vcard_photo_unreadable", { error: errorMessage(error) });
    return null;
  }
}
