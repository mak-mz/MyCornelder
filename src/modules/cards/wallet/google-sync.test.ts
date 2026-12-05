import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { sampleRecord } from "../template-designer";
import type { CardRecord } from "../view";
import { type GoogleSyncDeps, syncGoogleCard } from "./google-sync";

const ISSUER = "3388000000022123456";
const OBJECT_ID = `${ISSUER}.card_cmcard0001`;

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
    ...overrides,
  };
}

function deps(
  found: Awaited<ReturnType<GoogleSyncDeps["findCard"]>>,
  overrides: Partial<GoogleSyncDeps> = {},
): GoogleSyncDeps {
  return {
    config: {
      issuerId: ISSUER,
      account: { clientEmail: "wallet@cdm.iam.gserviceaccount.com", privateKey: "key" },
    },
    client: { upsertObject: vi.fn(async () => {}) },
    findCard: async () => found,
    baseUrl: "https://cards.cornelder.co.mz",
    logError: vi.fn(),
    ...overrides,
  };
}

describe("syncGoogleCard", () => {
  it("does nothing for a card that was never added to Google Wallet", async () => {
    const d = deps({ record: record(), googleObjectId: null, locale: "pt" });
    expect(await syncGoogleCard("cmcard0001", d)).toBe("skipped");
    expect(d.client.upsertObject).not.toHaveBeenCalled();
  });

  it("does nothing while Google Wallet is not configured, or the card is gone", async () => {
    const configured = {
      record: record(),
      googleObjectId: OBJECT_ID,
      locale: "pt" as const,
    };
    expect(await syncGoogleCard("cmcard0001", deps(configured, { config: null }))).toBe(
      "skipped",
    );
    expect(await syncGoogleCard("cmcard0001", deps(null))).toBe("skipped");
  });

  it("replaces a published card's pass with its current content, in the holder's language", async () => {
    const d = deps({ record: record(), googleObjectId: OBJECT_ID, locale: "en" });
    expect(await syncGoogleCard("cmcard0001", d)).toBe("updated");
    expect(d.client.upsertObject).toHaveBeenCalledWith(
      expect.objectContaining({
        id: OBJECT_ID,
        state: "ACTIVE",
        cardTitle: expect.objectContaining({
          defaultValue: {
            language: "en",
            value: DEFAULT_CARD_TEMPLATE.wallet.google.cardTitle.en,
          },
        }),
      }),
    );
  });

  it.each([
    ["suspended", { status: "SUSPENDED" as const }],
    ["revoked and detached by a reissue", { status: "REVOKED" as const, userId: null }],
    ["no longer consented", { publishConsentAt: null }],
  ])(
    "expires the pass of a card that is %s, without its personal data",
    async (_label, change) => {
      const d = deps({ record: record(change), googleObjectId: OBJECT_ID, locale: "pt" });
      expect(await syncGoogleCard("cmcard0001", d)).toBe("expired");
      expect(d.client.upsertObject).toHaveBeenCalledWith(
        expect.objectContaining({ id: OBJECT_ID, state: "EXPIRED", textModulesData: [] }),
      );
      const sent = JSON.stringify(vi.mocked(d.client.upsertObject).mock.calls[0][0]);
      expect(sent).not.toContain("Ana");
      expect(sent).not.toContain("+258");
    },
  );

  it("expires the pass even if the card's template no longer parses", async () => {
    const broken = record({ template: { brand: {}, fields: [], qr: {}, wallet: {} } });
    const d = deps({ record: broken, googleObjectId: OBJECT_ID, locale: "pt" });
    expect(await syncGoogleCard("cmcard0001", d)).toBe("expired");
    expect(d.client.upsertObject).toHaveBeenCalledWith(
      expect.objectContaining({ state: "EXPIRED" }),
    );
  });

  it("logs a failure instead of throwing, so the change that caused it stands", async () => {
    const error = new Error("503");
    const d = deps(
      { record: record(), googleObjectId: OBJECT_ID, locale: "pt" },
      {
        client: {
          upsertObject: vi.fn(async () => {
            throw error;
          }),
        },
      },
    );
    expect(await syncGoogleCard("cmcard0001", d)).toBe("failed");
    expect(d.logError).toHaveBeenCalledWith("cards.google_wallet_sync_failed", error, {
      cardId: "cmcard0001",
    });
  });
});
