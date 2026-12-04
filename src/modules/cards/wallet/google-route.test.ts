import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { sampleRecord } from "../template-designer";
import type { CardRecord } from "../view";
import { GOOGLE_SAVE_URL } from "./google";
import { type GoogleSaveDeps, googleSaveResponse } from "./google-route";

const ISSUER = "3388000000022123456";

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

function deps(overrides: Partial<GoogleSaveDeps> = {}): GoogleSaveDeps {
  return {
    config: {
      issuerId: ISSUER,
      account: { clientEmail: "wallet@cdm.iam.gserviceaccount.com", privateKey: "key" },
    },
    isEnabled: async () => true,
    crossSite: false,
    currentUserId: async () => "user-1",
    findOwnCard: async () => record(),
    locale: async () => "pt",
    client: { upsertClass: vi.fn(async () => {}), upsertObject: vi.fn(async () => {}) },
    rememberObject: vi.fn(async () => {}),
    sign: vi.fn(() => "signed.jwt.token"),
    baseUrl: "https://cards.cornelder.co.mz",
    appOrigin: "https://intranet.cornelder.co.mz",
    now: () => new Date("2026-12-05T10:00:00Z"),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("googleSaveResponse", () => {
  it("creates the pass and sends the holder to Google's save page", async () => {
    const d = deps();
    const response = await googleSaveResponse("ana-exemplo", d);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${GOOGLE_SAVE_URL}signed.jwt.token`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(d.client.upsertClass).toHaveBeenCalledWith({
      id: `${ISSUER}.cdm_business_card`,
    });
    expect(d.client.upsertObject).toHaveBeenCalledWith(
      expect.objectContaining({
        id: `${ISSUER}.card_cmcard0001`,
        state: "ACTIVE",
        barcode: {
          type: "QR_CODE",
          value: "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
        },
      }),
    );
    expect(d.rememberObject).toHaveBeenCalledWith(
      "cmcard0001",
      `${ISSUER}.card_cmcard0001`,
    );
    expect(d.sign).toHaveBeenCalledWith(
      expect.objectContaining({
        iss: "wallet@cdm.iam.gserviceaccount.com",
        typ: "savetowallet",
        origins: ["https://intranet.cornelder.co.mz"],
        payload: { genericObjects: [{ id: `${ISSUER}.card_cmcard0001` }] },
      }),
      "key",
    );
  });

  it("is not found while Google Wallet is not configured or cards are off", async () => {
    expect((await googleSaveResponse("ana-exemplo", deps({ config: null }))).status).toBe(
      404,
    );
    const off = deps({ isEnabled: async () => false });
    expect((await googleSaveResponse("ana-exemplo", off)).status).toBe(404);
  });

  it("needs a session", async () => {
    const response = await googleSaveResponse(
      "ana-exemplo",
      deps({ currentUserId: async () => null }),
    );
    expect(response.status).toBe(401);
  });

  it("only serves the holder's own card", async () => {
    expect((await googleSaveResponse("someone-else", deps())).status).toBe(404);
    const none = deps({ findOwnCard: async () => null });
    expect((await googleSaveResponse("ana-exemplo", none)).status).toBe(404);
  });

  it("sends an unpublished card back to My card without calling Google", async () => {
    const d = deps({ findOwnCard: async () => record({ publishConsentAt: null }) });
    const response = await googleSaveResponse("ana-exemplo", d);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/profile/card?wallet=unavailable");
    expect(d.client.upsertObject).not.toHaveBeenCalled();
  });

  it("logs a Google failure and says so on My card", async () => {
    const d = deps({
      client: {
        upsertClass: vi.fn(async () => {}),
        upsertObject: vi.fn(async () => {
          throw new Error("403");
        }),
      },
    });
    const response = await googleSaveResponse("ana-exemplo", d);
    expect(response.headers.get("location")).toBe("/profile/card?wallet=failed");
    expect(d.logError).toHaveBeenCalledWith(
      "cards.google_wallet_save_failed",
      expect.any(Error),
      {
        cardId: "cmcard0001",
      },
    );
    expect(d.rememberObject).not.toHaveBeenCalled();
  });

  it("refuses a request started from another site", async () => {
    const d = deps({ crossSite: true });
    expect((await googleSaveResponse("ana-exemplo", d)).status).toBe(403);
    expect(d.client.upsertClass).not.toHaveBeenCalled();
  });

  it("still opens Google when only noting the object id fails; the next save retries", async () => {
    const d = deps({
      rememberObject: vi.fn(async () => {
        throw new Error("db down");
      }),
    });
    const response = await googleSaveResponse("ana-exemplo", d);
    expect(response.headers.get("location")).toBe(`${GOOGLE_SAVE_URL}signed.jwt.token`);
    expect(d.logError).toHaveBeenCalledWith(
      "cards.google_wallet_remember_failed",
      expect.any(Error),
      { cardId: "cmcard0001" },
    );
  });
});
