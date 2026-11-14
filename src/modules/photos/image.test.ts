import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  MAX_PHOTO_BYTES,
  PHOTO_SIZE_PX,
  PhotoValidationError,
  processProfilePhoto,
} from "./image";

async function samplePng(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: { r: 46, g: 46, b: 111 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

describe("processProfilePhoto", () => {
  it("crops any photo to a small square WebP", async () => {
    const bytes = await samplePng(1200, 800);
    const result = await processProfilePhoto({ bytes, type: "image/png" });
    const meta = await sharp(result.data).metadata();
    expect(result.mimeType).toBe("image/webp");
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(PHOTO_SIZE_PX);
    expect(meta.height).toBe(PHOTO_SIZE_PX);
  });

  it("rejects file types other than JPEG, PNG and WebP", async () => {
    const bytes = await samplePng(10, 10);
    await expect(processProfilePhoto({ bytes, type: "image/gif" })).rejects.toMatchObject(
      {
        code: "type",
      },
    );
  });

  it("rejects files above the size limit", async () => {
    const bytes = new Uint8Array(MAX_PHOTO_BYTES + 1);
    await expect(
      processProfilePhoto({ bytes, type: "image/jpeg" }),
    ).rejects.toBeInstanceOf(PhotoValidationError);
    await expect(
      processProfilePhoto({ bytes, type: "image/jpeg" }),
    ).rejects.toMatchObject({
      code: "size",
    });
  });

  it("rejects bytes that are not a readable image", async () => {
    const bytes = new TextEncoder().encode("not an image");
    await expect(processProfilePhoto({ bytes, type: "image/png" })).rejects.toMatchObject(
      {
        code: "invalid",
      },
    );
  });
});
