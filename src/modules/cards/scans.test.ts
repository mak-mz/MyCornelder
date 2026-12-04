import { describe, expect, it, vi } from "vitest";
import {
  type ScanRecorderDeps,
  createScanRecorder,
  isLikelyBot,
  parseScanSource,
  scanRetentionCutoff,
} from "./scans";

describe("parseScanSource", () => {
  it("reads the source the QR code, NFC tag, link or wallet pass put on the URL", () => {
    expect(parseScanSource("qr")).toBe("QR");
    expect(parseScanSource("nfc")).toBe("NFC");
    expect(parseScanSource("link")).toBe("LINK");
    expect(parseScanSource("wallet")).toBe("WALLET");
    expect(parseScanSource(["qr", "nfc"])).toBe("QR");
  });

  it("ignores a missing or unknown source", () => {
    expect(parseScanSource(undefined)).toBeNull();
    expect(parseScanSource("")).toBeNull();
    expect(parseScanSource("QR")).toBeNull();
    expect(parseScanSource("toString")).toBeNull();
    expect(parseScanSource([])).toBeNull();
  });
});

describe("isLikelyBot", () => {
  it("spots crawlers and link-preview fetchers", () => {
    expect(isLikelyBot("WhatsApp/2.23.20.0 A")).toBe(true);
    expect(isLikelyBot("facebookexternalhit/1.1")).toBe(true);
    expect(isLikelyBot("Slackbot-LinkExpanding 1.0")).toBe(true);
    expect(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isLikelyBot("curl/8.4.0")).toBe(true);
    expect(isLikelyBot(null)).toBe(true);
    expect(isLikelyBot("")).toBe(true);
  });

  it("lets phones and browsers through", () => {
    expect(
      isLikelyBot(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toBe(false);
    expect(
      isLikelyBot("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile"),
    ).toBe(false);
  });
});

describe("scanRetentionCutoff", () => {
  it("keeps 24 months of scans", () => {
    expect(scanRetentionCutoff(new Date("2026-12-05T10:00:00Z")).toISOString()).toBe(
      "2024-12-05T10:00:00.000Z",
    );
  });
});

const NOW = new Date("2026-12-05T10:00:00Z");

function deps(overrides: Partial<ScanRecorderDeps> = {}): ScanRecorderDeps {
  return {
    analyticsOn: vi.fn(async () => true),
    save: vi.fn(async () => undefined),
    purgeBefore: vi.fn(async () => 0),
    now: () => NOW,
    logError: vi.fn(),
    ...overrides,
  };
}

describe("createScanRecorder", () => {
  it("saves the scan when analytics is on, and purges old scans", async () => {
    const d = deps();
    await createScanRecorder(d)({ cardId: "c1", source: "QR", visitor: null });
    expect(d.save).toHaveBeenCalledWith("c1", "QR");
    expect(d.purgeBefore).toHaveBeenCalledWith(new Date("2024-12-05T10:00:00Z"));
  });

  it("saves nothing while analytics is off, but still purges old scans", async () => {
    const d = deps({ analyticsOn: vi.fn(async () => false) });
    await createScanRecorder(d)({ cardId: "c1", source: "QR", visitor: null });
    expect(d.save).not.toHaveBeenCalled();
    expect(d.purgeBefore).toHaveBeenCalledOnce();
  });

  it("counts a visitor once per card and source every 30 minutes", async () => {
    let now = NOW;
    const d = deps({ now: () => now });
    const record = createScanRecorder(d);
    await record({ cardId: "c1", source: "QR", visitor: "v1" });
    await record({ cardId: "c1", source: "QR", visitor: "v1" });
    await record({ cardId: "c1", source: "NFC", visitor: "v1" });
    await record({ cardId: "c2", source: "QR", visitor: "v1" });
    await record({ cardId: "c1", source: "QR", visitor: "v2" });
    expect(d.save).toHaveBeenCalledTimes(4);
    now = new Date("2026-12-05T10:31:00Z");
    await record({ cardId: "c1", source: "QR", visitor: "v1" });
    expect(d.save).toHaveBeenCalledTimes(5);
  });

  it("cannot tell visitors apart without a key, so counts every opening", async () => {
    const d = deps();
    const record = createScanRecorder(d);
    await record({ cardId: "c1", source: "QR", visitor: null });
    await record({ cardId: "c1", source: "QR", visitor: null });
    expect(d.save).toHaveBeenCalledTimes(2);
  });

  it("remembers a bounded number of visitors", async () => {
    const d = deps();
    const record = createScanRecorder(d, { maxVisitors: 2 });
    await record({ cardId: "c1", source: "QR", visitor: "v1" });
    await record({ cardId: "c1", source: "QR", visitor: "v2" });
    await record({ cardId: "c1", source: "QR", visitor: "v3" });
    // v1 was forgotten to make room, so it counts again.
    await record({ cardId: "c1", source: "QR", visitor: "v1" });
    expect(d.save).toHaveBeenCalledTimes(4);
  });

  it("purges at most once a day", async () => {
    let now = NOW;
    const d = deps({ now: () => now });
    const record = createScanRecorder(d);
    await record({ cardId: "c1", source: "QR", visitor: null });
    now = new Date("2026-12-05T20:00:00Z");
    await record({ cardId: "c1", source: "LINK", visitor: null });
    expect(d.save).toHaveBeenCalledTimes(2);
    expect(d.purgeBefore).toHaveBeenCalledTimes(1);
    now = new Date("2026-12-06T10:00:00Z");
    await record({ cardId: "c1", source: "NFC", visitor: null });
    expect(d.purgeBefore).toHaveBeenCalledTimes(2);
  });

  it("never throws: a failed save or purge is logged", async () => {
    const d = deps({
      save: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    await expect(
      createScanRecorder(d)({ cardId: "c1", source: "QR", visitor: null }),
    ).resolves.toBeUndefined();
    expect(d.logError).toHaveBeenCalledWith(
      "cards.scan_record_failed",
      expect.any(Error),
      {
        cardId: "c1",
      },
    );

    const p = deps({
      purgeBefore: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    await createScanRecorder(p)({ cardId: "c1", source: "QR", visitor: null });
    expect(p.save).toHaveBeenCalled();
    expect(p.logError).toHaveBeenCalledWith(
      "cards.scan_purge_failed",
      expect.any(Error),
      {},
    );
  });
});
