import sharp from "sharp";

/** Largest upload accepted before resizing; stays under Vercel's 4.5 MB request limit. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Side of the stored square photo, enough for a 2x retina large avatar. */
export const PHOTO_SIZE_PX = 400;
const WEBP_QUALITY = 82;
/** Refuse decompression bombs before resizing. */
const MAX_INPUT_PIXELS = 40_000_000;

export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type PhotoErrorCode = "type" | "size" | "invalid";

export class PhotoValidationError extends Error {
  constructor(readonly code: PhotoErrorCode) {
    super(`Invalid profile photo: ${code}`);
    this.name = "PhotoValidationError";
  }
}

export interface PhotoInput {
  bytes: Uint8Array;
  /** MIME type reported by the browser; checked again by decoding. */
  type: string;
}

export interface ProcessedPhoto {
  data: Buffer;
  mimeType: "image/webp";
}

/**
 * Validates an uploaded photo and turns it into a square WebP. Decoding also
 * strips any metadata (location, camera) and honours the EXIF orientation.
 */
export async function processProfilePhoto(input: PhotoInput): Promise<ProcessedPhoto> {
  if (!(ACCEPTED_PHOTO_TYPES as readonly string[]).includes(input.type)) {
    throw new PhotoValidationError("type");
  }
  if (input.bytes.byteLength > MAX_PHOTO_BYTES) throw new PhotoValidationError("size");

  try {
    const data = await sharp(input.bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(PHOTO_SIZE_PX, PHOTO_SIZE_PX, { fit: "cover", position: "attention" })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
    return { data, mimeType: "image/webp" };
  } catch {
    throw new PhotoValidationError("invalid");
  }
}
