// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { photoToJpegBase64 } from "./photo-jpeg";

async function webp(width: number, height: number, noise = false): Promise<Uint8Array> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let i = 0; i < pixels.length; i += 1) {
    pixels[i] = noise ? Math.floor(Math.random() * 256) : (i * 7) % 256;
  }
  return new Uint8Array(
    await sharp(pixels, { raw: { width, height, channels: 3 } })
      .webp()
      .toBuffer(),
  );
}

describe("photoToJpegBase64", () => {
  it("converts the stored WebP to a square JPEG", async () => {
    const base64 = await photoToJpegBase64(await webp(800, 600));
    expect(base64).not.toBeNull();
    const meta = await sharp(Buffer.from(base64!, "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(meta.height);
    expect(meta.width).toBeLessThanOrEqual(400);
  });

  it("stays within the vCard photo limit even for a noisy photo", async () => {
    const base64 = await photoToJpegBase64(await webp(1200, 1200, true));
    expect(base64 === null || base64.length <= 200_000).toBe(true);
    expect(base64 === null || base64.length % 4 === 0).toBe(true);
  });

  it("is null for data that is not an image", async () => {
    expect(await photoToJpegBase64(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
