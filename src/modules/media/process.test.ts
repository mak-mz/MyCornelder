import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MAX_MEDIA_BYTES, prepareMedia } from "./process";

async function png(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: { width, height, channels: 3, background: "#2E2E6F" },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

/** Smallest bytes that start like a WebM (EBML) file. */
const WEBM_HEADER = new Uint8Array([
  0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01,
]);

describe("prepareMedia", () => {
  it("converts any image to WebP within the size box, keeping its ratio", async () => {
    const result = await prepareMedia(
      { bytes: await png(3000, 1500), type: "image/png" },
      { maxWidth: 1600, maxHeight: 1600 },
    );
    expect(result).toMatchObject({
      kind: "image",
      mimeType: "image/webp",
      width: 1600,
      height: 800,
    });
    expect((await sharp(result.data).metadata()).format).toBe("webp");
  });

  it("never enlarges small images", async () => {
    const result = await prepareMedia(
      { bytes: await png(300, 200), type: "image/jpeg" },
      { maxWidth: 1600, maxHeight: 1600 },
    );
    expect(result).toMatchObject({ width: 300, height: 200 });
  });

  it("accepts WebM video as it is and checks it really is WebM", async () => {
    const video = await prepareMedia({ bytes: WEBM_HEADER, type: "video/webm" }, {});
    expect(video).toMatchObject({ kind: "video", mimeType: "video/webm" });
    await expect(
      prepareMedia({ bytes: new TextEncoder().encode("fake"), type: "video/webm" }, {}),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("asks for WebM when another video format reaches the server", async () => {
    await expect(
      prepareMedia({ bytes: WEBM_HEADER, type: "video/mp4" }, {}),
    ).rejects.toMatchObject({ code: "video_format" });
  });

  it("rejects other file types and oversized files", async () => {
    await expect(
      prepareMedia({ bytes: new Uint8Array(10), type: "application/pdf" }, {}),
    ).rejects.toMatchObject({ code: "type" });
    await expect(
      prepareMedia({ bytes: new Uint8Array(MAX_MEDIA_BYTES + 1), type: "image/png" }, {}),
    ).rejects.toMatchObject({ code: "size" });
  });

  it("keeps a PDF as it is when the purpose allows PDFs", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7\n%fake");
    const result = await prepareMedia({ bytes, type: "application/pdf" }, {}, true);
    expect(result).toMatchObject({ kind: "pdf", mimeType: "application/pdf" });
    expect(result.data.byteLength).toBe(bytes.byteLength);
  });

  it("refuses a PDF where the purpose does not allow PDFs", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7");
    await expect(
      prepareMedia({ bytes, type: "application/pdf" }, {}),
    ).rejects.toMatchObject({ code: "type" });
  });

  it("refuses a file that claims to be a PDF but is not", async () => {
    const bytes = new TextEncoder().encode("<html>not a pdf</html>");
    await expect(
      prepareMedia({ bytes, type: "application/pdf" }, {}, true),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});
