import JSZip from "jszip";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { sampleRecord } from "../template-designer";
import type { CardRecord } from "../view";
import {
  type ApplePassCard,
  type RenderPassDeps,
  applePassAuthToken,
  isPassAuthorised,
  renderApplePass,
} from "./apple-pass";
import { testCertificates } from "./test-certificates";

const SECRET = "s".repeat(40);
const CERTS = testCertificates();

function png(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

function record(overrides: Partial<CardRecord> = {}): CardRecord {
  const draft = {
    name: "Cornelder",
    isDefault: true,
    departmentId: null,
    locationId: null,
    ...DEFAULT_CARD_TEMPLATE,
    fields: [...DEFAULT_CARD_TEMPLATE.fields],
  };
  return {
    ...sampleRecord(draft, "Ana Exemplo"),
    id: "cmcard0001",
    slug: "ana-exemplo",
    userId: "user-1",
    ...overrides,
  };
}

function card(overrides: Partial<CardRecord> = {}): ApplePassCard {
  return {
    id: "cmcard0001",
    appleSerial: "cmserial0001",
    locale: "pt",
    record: record(overrides),
  };
}

async function deps(overrides: Partial<RenderPassDeps> = {}): Promise<RenderPassDeps> {
  return {
    settings: {
      config: { passTypeId: "pass.mz.co.cornelder.card", teamId: "ABCDE12345" },
      certificates: CERTS,
      tokenSecret: SECRET,
    },
    baseUrl: "https://cards.cornelder.co.mz",
    webServiceUrl: "https://intranet.cornelder.co.mz/api/wallet/apple",
    artwork: {
      icon: await png(64, 64),
      // Told apart by size: the light logo is the one for dark backgrounds.
      lightLogo: await png(400, 100),
      darkLogo: await png(200, 100),
    },
    findPhoto: vi.fn(async () => ({ data: new Uint8Array(await png(120, 120)) })),
    now: () => new Date("2026-12-05T10:00:00Z"),
    ...overrides,
  };
}

async function open(pkpass: Buffer) {
  const zip = await JSZip.loadAsync(pkpass);
  const pass = JSON.parse(await zip.file("pass.json")!.async("string"));
  return { zip, pass, names: Object.keys(zip.files) };
}

describe("applePassAuthToken", () => {
  it("is fixed per serial and secret, and long enough for Wallet", () => {
    const token = applePassAuthToken("cmserial0001", SECRET);
    expect(token).toBe(applePassAuthToken("cmserial0001", SECRET));
    expect(token).not.toBe(applePassAuthToken("cmserial0002", SECRET));
    expect(token).not.toBe(applePassAuthToken("cmserial0001", "t".repeat(40)));
    expect(token.length).toBeGreaterThanOrEqual(16);
  });
});

describe("isPassAuthorised", () => {
  const token = applePassAuthToken("cmserial0001", SECRET);

  it("accepts the pass's own token in Wallet's header", () => {
    expect(isPassAuthorised("cmserial0001", `ApplePass ${token}`, SECRET)).toBe(true);
  });

  it("refuses another pass's token, another scheme or no header", () => {
    expect(isPassAuthorised("cmserial0002", `ApplePass ${token}`, SECRET)).toBe(false);
    expect(isPassAuthorised("cmserial0001", `Bearer ${token}`, SECRET)).toBe(false);
    expect(isPassAuthorised("cmserial0001", "ApplePass short", SECRET)).toBe(false);
    expect(isPassAuthorised("cmserial0001", null, SECRET)).toBe(false);
  });
});

describe("renderApplePass", () => {
  it("packs the published card with its QR code, updates address and pictures", async () => {
    const d = await deps();
    const { pass, names } = await open(await renderApplePass(card(), d));
    expect(pass.serialNumber).toBe("cmserial0001");
    expect(pass.voided).toBeUndefined();
    expect(pass.barcodes[0].message).toBe(
      "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
    );
    expect(pass.webServiceURL).toBe("https://intranet.cornelder.co.mz/api/wallet/apple");
    expect(pass.authenticationToken).toBe(applePassAuthToken("cmserial0001", SECRET));
    expect(names).toEqual(
      expect.arrayContaining([
        "pass.json",
        "manifest.json",
        "signature",
        "icon.png",
        "logo.png",
      ]),
    );
    expect(names).not.toContain("thumbnail.png");
    expect(d.findPhoto).not.toHaveBeenCalled();
  });

  it("uses the light logo on a dark background", async () => {
    const { zip } = await open(await renderApplePass(card(), await deps()));
    const logo = await sharp(await zip.file("logo.png")!.async("nodebuffer")).metadata();
    // Default Cornelder background is dark blue: the 4:1 light logo fits as 160 × 40.
    expect([logo.width, logo.height]).toEqual([160, 40]);
  });

  it("adds the holder's photo when the card shows one", async () => {
    const d = await deps();
    const withPhoto = record();
    const profile = { ...withPhoto.user!.profile!, photoKey: "photo-1" };
    const { names } = await open(
      await renderApplePass(card({ user: { ...withPhoto.user!, profile } }), d),
    );
    expect(d.findPhoto).toHaveBeenCalledWith("user-1");
    expect(names).toContain("thumbnail.png");
  });

  it("voids the pass of a hidden card, with nothing personal in it", async () => {
    const d = await deps();
    const { pass, names } = await open(
      await renderApplePass(card({ status: "SUSPENDED" }), d),
    );
    expect(pass.voided).toBe(true);
    expect(pass.barcodes).toBeUndefined();
    expect(JSON.stringify(pass)).not.toContain("Ana");
    expect(names).not.toContain("thumbnail.png");
    expect(d.findPhoto).not.toHaveBeenCalled();
  });
});
