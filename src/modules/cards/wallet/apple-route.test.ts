import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { sampleRecord } from "../template-designer";
import type { CardRecord } from "../view";
import type { ApplePassCard } from "./apple-pass";
import { type AppleDownloadDeps, appleDownloadResponse } from "./apple-route";
import { testCertificates } from "./test-certificates";

function passCard(overrides: Partial<CardRecord> = {}): ApplePassCard {
  const draft = {
    name: "Cornelder",
    isDefault: true,
    departmentId: null,
    locationId: null,
    ...DEFAULT_CARD_TEMPLATE,
    fields: [...DEFAULT_CARD_TEMPLATE.fields],
  };
  return {
    id: "cmcard0001",
    appleSerial: "cmserial0001",
    locale: "pt",
    record: {
      ...sampleRecord(draft, "Ana Exemplo"),
      id: "cmcard0001",
      slug: "ana-exemplo",
      userId: "user-1",
      ...overrides,
    },
  };
}

function deps(overrides: Partial<AppleDownloadDeps> = {}): AppleDownloadDeps {
  return {
    settings: {
      config: { passTypeId: "pass.mz.co.cornelder.card", teamId: "ABCDE12345" },
      certificates: testCertificates(),
      tokenSecret: "s".repeat(40),
    },
    isEnabled: async () => true,
    crossSite: false,
    currentUserId: async () => "user-1",
    findOwnCard: vi.fn(async () => passCard()),
    renderPass: vi.fn(async () => Buffer.from("pkpass")),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("appleDownloadResponse", () => {
  it("sends the holder's signed pass for Wallet to open", async () => {
    const d = deps();
    const response = await appleDownloadResponse("ana-exemplo", d);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/vnd.apple.pkpass");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="cornelder-card.pkpass"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe("pkpass");
    expect(d.findOwnCard).toHaveBeenCalledWith("user-1");
  });

  it("is not there while Apple Wallet or the cards module is off", async () => {
    expect(
      (await appleDownloadResponse("ana-exemplo", deps({ settings: null }))).status,
    ).toBe(404);
    const off = deps({ isEnabled: async () => false });
    expect((await appleDownloadResponse("ana-exemplo", off)).status).toBe(404);
  });

  it("refuses a request another site set off", async () => {
    const response = await appleDownloadResponse(
      "ana-exemplo",
      deps({ crossSite: true }),
    );
    expect(response.status).toBe(403);
  });

  it("needs a session, and only gives holders their own card", async () => {
    const anonymous = deps({ currentUserId: async () => null });
    expect((await appleDownloadResponse("ana-exemplo", anonymous)).status).toBe(401);
    const d = deps();
    expect((await appleDownloadResponse("someone-else", d)).status).toBe(404);
    expect(d.renderPass).not.toHaveBeenCalled();
    const none = deps({ findOwnCard: vi.fn(async () => null) });
    expect((await appleDownloadResponse("ana-exemplo", none)).status).toBe(404);
  });

  it("sends an unpublished card back to My card", async () => {
    const d = deps({ findOwnCard: vi.fn(async () => passCard({ status: "DRAFT" })) });
    const response = await appleDownloadResponse("ana-exemplo", d);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/profile/card?wallet=unavailable");
    expect(d.renderPass).not.toHaveBeenCalled();
  });

  it("logs and sends the holder back when the pass cannot be made", async () => {
    const d = deps({
      renderPass: vi.fn(async () => {
        throw new Error("bad key");
      }),
    });
    const response = await appleDownloadResponse("ana-exemplo", d);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/profile/card?wallet=failed");
    expect(d.logError).toHaveBeenCalledWith(
      "cards.apple_wallet_download_failed",
      expect.any(Error),
      { cardId: "cmcard0001" },
    );
  });
});
