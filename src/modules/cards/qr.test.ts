// @vitest-environment node
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { cardUrl, renderQrPng, renderQrSvg } from "./qr";

const qr = DEFAULT_CARD_TEMPLATE.qr;
const plainQr = { ...qr, withLogo: false, errorCorrection: "M" as const };
// 1×1 transparent PNG.
const LOGO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

describe("cardUrl", () => {
  it("builds the permanent card URL with its scan source", () => {
    expect(cardUrl("https://cards.cornelder.co.mz", "ana-machava", "qr")).toBe(
      "https://cards.cornelder.co.mz/c/ana-machava?s=qr",
    );
  });

  it("leaves the source out when there is none, and ignores a trailing slash", () => {
    expect(cardUrl("https://cards.cornelder.co.mz/", "ana-machava")).toBe(
      "https://cards.cornelder.co.mz/c/ana-machava",
    );
  });

  it("refuses a slug that is not a card slug", () => {
    expect(() => cardUrl("https://x.example", "../admin")).toThrow();
  });
});

describe("renderQrSvg", () => {
  it("draws the code in the template's colours", async () => {
    const svg = await renderQrSvg({ url: "https://x.example/c/a?s=qr", qr: plainQr });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain(qr.foregroundColor);
    expect(svg).toContain(qr.backgroundColor);
    expect(svg).not.toContain("<image");
  });

  it("puts the logo in the centre when the template asks for one", async () => {
    const svg = await renderQrSvg({
      url: "https://x.example/c/a?s=qr",
      qr,
      logo: { png: LOGO },
    });
    expect(svg).toContain('<image href="data:image/png;base64,');
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
  });

  it("leaves the logo out when the template does not use one", async () => {
    const svg = await renderQrSvg({
      url: "https://x.example/c/a?s=qr",
      qr: plainQr,
      logo: { png: LOGO },
    });
    expect(svg).not.toContain("<image");
  });
});

describe("renderQrPng", () => {
  it("rasterises the code at the requested size", async () => {
    const png = await renderQrPng(
      { url: "https://x.example/c/a?s=qr", qr, logo: { png: LOGO } },
      512,
    );
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe("png");
    expect(meta.width).toBe(512);
    expect(meta.height).toBe(512);
  });

  it("refuses sizes outside the supported range", async () => {
    await expect(
      renderQrPng({ url: "https://x.example", qr: plainQr }, 10),
    ).rejects.toThrow();
    await expect(
      renderQrPng({ url: "https://x.example", qr: plainQr }, 10_000),
    ).rejects.toThrow();
  });
});
