import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { fieldsFor } from "../privacy";
import { sampleRecord } from "../template-designer";
import { type PublicCard, resolveRecord } from "../view";
import { buildPassJson, hexToRgb, voidedPassJson } from "./apple";

const CONFIG = { passTypeId: "pass.mz.co.cornelder.card", teamId: "ABCDE12345" };
const CARD_URL = "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet";
const WEB_SERVICE = {
  url: "https://cards.cornelder.co.mz/api/wallet/apple",
  token: "t".repeat(43),
};

function sampleCard(): PublicCard {
  const draft = {
    name: "Cornelder",
    isDefault: true,
    departmentId: null,
    locationId: null,
    ...DEFAULT_CARD_TEMPLATE,
    fields: [...DEFAULT_CARD_TEMPLATE.fields],
  };
  const resolved = resolveRecord(sampleRecord(draft, "Ana Exemplo"), "pt");
  if (!resolved) throw new Error("sample card did not resolve");
  return resolved.card;
}

describe("hexToRgb", () => {
  it("writes a template colour the way pass.json wants it", () => {
    expect(hexToRgb("#2E2E6F")).toBe("rgb(46, 46, 111)");
    expect(hexToRgb("#ffffff")).toBe("rgb(255, 255, 255)");
  });
});

describe("buildPassJson", () => {
  const card = sampleCard();
  const pass = buildPassJson({
    config: CONFIG,
    serial: "cmserial0001",
    card,
    locale: "pt",
    cardUrl: CARD_URL,
    organisation: "Cornelder de Moçambique",
    webService: WEB_SERVICE,
  });

  it("is a generic pass of the Cornelder pass type, with the template's colours", () => {
    const { apple } = card.wallet;
    expect(pass).toMatchObject({
      formatVersion: 1,
      passTypeIdentifier: CONFIG.passTypeId,
      teamIdentifier: CONFIG.teamId,
      serialNumber: "cmserial0001",
      organizationName: "Cornelder de Moçambique",
      description: card.wallet.google.cardTitle.pt,
      backgroundColor: hexToRgb(apple.backgroundColor),
      foregroundColor: hexToRgb(apple.foregroundColor),
      labelColor: hexToRgb(apple.labelColor),
    });
    expect(pass.voided).toBeUndefined();
  });

  it("shows the name as the primary field and at most four front fields", () => {
    expect(pass.generic.primaryFields).toEqual([
      expect.objectContaining({ key: "name", value: "Ana Exemplo" }),
    ]);
    const front = [...pass.generic.secondaryFields, ...pass.generic.auxiliaryFields];
    const expected = fieldsFor(card.fields, "appleFront")
      .filter((field) => field.source !== "profile.displayName")
      .slice(0, 4)
      .map((field) => field.value);
    expect(front.map((field) => field.value)).toEqual(expected);
    expect(pass.generic.secondaryFields.length).toBeLessThanOrEqual(2);
  });

  it("lists the back fields and the card's link on the back", () => {
    const back = fieldsFor(card.fields, "appleBack").map((field) => field.value);
    expect(pass.generic.backFields.map((field) => field.value)).toEqual([
      ...back,
      CARD_URL,
    ]);
    const keys = [
      ...pass.generic.primaryFields,
      ...pass.generic.secondaryFields,
      ...pass.generic.auxiliaryFields,
      ...pass.generic.backFields,
    ].map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("carries the card's link as a QR code", () => {
    expect(pass.barcodes).toEqual([
      { format: "PKBarcodeFormatQR", message: CARD_URL, messageEncoding: "iso-8859-1" },
    ]);
  });

  it("registers for updates only over HTTPS", () => {
    expect(pass.webServiceURL).toBe(WEB_SERVICE.url);
    expect(pass.authenticationToken).toBe(WEB_SERVICE.token);
    const local = buildPassJson({
      config: CONFIG,
      serial: "cmserial0001",
      card,
      locale: "pt",
      cardUrl: CARD_URL,
      organisation: "Cornelder de Moçambique",
      webService: {
        url: "http://localhost:3000/api/wallet/apple",
        token: WEB_SERVICE.token,
      },
    });
    expect(local.webServiceURL).toBeUndefined();
    expect(local.authenticationToken).toBeUndefined();
    const none = buildPassJson({
      config: CONFIG,
      serial: "cmserial0001",
      card,
      locale: "pt",
      cardUrl: CARD_URL,
      organisation: "Cornelder de Moçambique",
      webService: null,
    });
    expect(none.webServiceURL).toBeUndefined();
  });
});

describe("voidedPassJson", () => {
  it("keeps only the template's look, so nothing personal stays on the phone", () => {
    const voided = voidedPassJson({
      config: CONFIG,
      serial: "cmserial0001",
      wallet: DEFAULT_CARD_TEMPLATE.wallet,
      locale: "en",
      organisation: "Cornelder de Moçambique",
      webService: WEB_SERVICE,
    });
    expect(voided).toEqual({
      formatVersion: 1,
      passTypeIdentifier: CONFIG.passTypeId,
      teamIdentifier: CONFIG.teamId,
      serialNumber: "cmserial0001",
      organizationName: "Cornelder de Moçambique",
      description: DEFAULT_CARD_TEMPLATE.wallet.google.cardTitle.en,
      backgroundColor: hexToRgb(DEFAULT_CARD_TEMPLATE.wallet.apple.backgroundColor),
      foregroundColor: hexToRgb(DEFAULT_CARD_TEMPLATE.wallet.apple.foregroundColor),
      labelColor: hexToRgb(DEFAULT_CARD_TEMPLATE.wallet.apple.labelColor),
      webServiceURL: WEB_SERVICE.url,
      authenticationToken: WEB_SERVICE.token,
      voided: true,
      generic: {
        primaryFields: [
          { key: "name", value: DEFAULT_CARD_TEMPLATE.wallet.google.cardTitle.en },
        ],
        secondaryFields: [],
        auxiliaryFields: [],
        backFields: [],
      },
    });
  });
});
