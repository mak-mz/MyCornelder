import sharp from "sharp";

/** Largest upload; stays under Vercel's 4.5 MB request limit. */
export const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const WEBP_QUALITY = 82;
/** Refuse decompression bombs before resizing. */
const MAX_INPUT_PIXELS = 50_000_000;
/** Every PDF starts with "%PDF-". */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d];
/** First four bytes of every WebM/Matroska file (EBML header). */
const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

export type MediaErrorCode = "type" | "size" | "invalid" | "video_format";

export class MediaValidationError extends Error {
  constructor(readonly code: MediaErrorCode) {
    super(`Invalid media: ${code}`);
    this.name = "MediaValidationError";
  }
}

export interface MediaInput {
  bytes: Uint8Array;
  type: string;
}

export interface MediaBox {
  maxWidth?: number;
  maxHeight?: number;
}

export interface PreparedMedia {
  kind: "image" | "video" | "pdf";
  mimeType: "image/webp" | "video/webm" | "application/pdf";
  data: Buffer;
  width: number | null;
  height: number | null;
}

const DEFAULT_MAX_SIDE = 1920;

async function toWebp(bytes: Uint8Array, box: MediaBox): Promise<PreparedMedia> {
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: box.maxWidth ?? DEFAULT_MAX_SIDE,
        height: box.maxHeight ?? DEFAULT_MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    return {
      kind: "image",
      mimeType: "image/webp",
      data,
      width: info.width,
      height: info.height,
    };
  } catch {
    throw new MediaValidationError("invalid");
  }
}

function isWebm(bytes: Uint8Array): boolean {
  return EBML_MAGIC.every((value, index) => bytes[index] === value);
}

function isPdf(bytes: Uint8Array): boolean {
  return PDF_MAGIC.every((value, index) => bytes[index] === value);
}

/**
 * Every image is stored as WebP; every video must already be WebM; a PDF
 * (only where `allowPdf`) is kept as it is. Video is
 * converted in the browser before upload (see video-to-webm.ts), because
 * transcoding does not fit in a serverless function.
 */
export async function prepareMedia(
  input: MediaInput,
  box: MediaBox,
  allowPdf = false,
): Promise<PreparedMedia> {
  if (input.bytes.byteLength > MAX_MEDIA_BYTES) throw new MediaValidationError("size");
  if (input.type === "application/pdf" && allowPdf) {
    if (!isPdf(input.bytes)) throw new MediaValidationError("invalid");
    return {
      kind: "pdf",
      mimeType: "application/pdf",
      data: Buffer.from(input.bytes),
      width: null,
      height: null,
    };
  }
  if (IMAGE_TYPES.includes(input.type)) return toWebp(input.bytes, box);
  if (input.type === "video/webm") {
    if (!isWebm(input.bytes)) throw new MediaValidationError("invalid");
    return {
      kind: "video",
      mimeType: "video/webm",
      data: Buffer.from(input.bytes),
      width: null,
      height: null,
    };
  }
  if (input.type.startsWith("video/")) throw new MediaValidationError("video_format");
  throw new MediaValidationError("type");
}
