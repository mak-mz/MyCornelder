import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "../defaults";
import { fieldsFor } from "../privacy";
import { sampleRecord } from "../template-designer";
import { type PublicCard, resolveRecord } from "../view";
import {
  GOOGLE_SAVE_URL,
  buildGenericClass,
  buildExpiredObject,
  buildGenericObject,
  googleWalletIds,
  parseServiceAccount,
  saveJwtClaims,
  saveUrl,
} from "./google";

const ISSUER = "3388000000022123456";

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

function encode(json: unknown): string {
  return Buffer.from(JSON.stringify(json)).toString("base64");
}

describe("parseServiceAccount", () => {
  it("reads the email and private key from the base64 key file", () => {
    const account = parseServiceAccount(
      encode({
        type: "service_account",
        client_email: "wallet@cdm.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
      }),
    );
    expect(account).toEqual({
      clientEmail: "wallet@cdm.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
    });
  });

  it("returns null for anything that is not a service account key", () => {
    expect(parseServiceAccount("not base64 json")).toBeNull();
    expect(parseServiceAccount(encode({ client_email: "x@y.z" }))).toBeNull();
    expect(
      parseServiceAccount(encode({ client_email: "nope", private_key: "k" })),
    ).toBeNull();
  });
});

describe("googleWalletIds", () => {
  it("uses one class for every card and one object per card, under the issuer", () => {
    expect(googleWalletIds(ISSUER, "cmcard0001")).toEqual({
      classId: `${ISSUER}.cdm_business_card`,
      objectId: `${ISSUER}.card_cmcard0001`,
    });
  });

  it("refuses ids Google would reject", () => {
    expect(() => googleWalletIds(ISSUER, "card/../x")).toThrow();
    expect(() => googleWalletIds("issuer", "cmcard0001")).toThrow();
  });
});

describe("buildGenericClass", () => {
  it("is just the class id", () => {
    expect(buildGenericClass(`${ISSUER}.cdm_business_card`)).toEqual({
      id: `${ISSUER}.cdm_business_card`,
    });
  });
});

describe("buildGenericObject", () => {
  const card = sampleCard();
  const ids = googleWalletIds(ISSUER, "cmcard0001");
  const object = buildGenericObject({
    ids,
    card,
    locale: "pt",
    cardUrl: "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
    logoUrl: "https://cards.cornelder.co.mz/brand/icon.png",
  });

  it("is an active object of the card class with the template's colour and title", () => {
    expect(object).toMatchObject({
      id: ids.objectId,
      classId: ids.classId,
      state: "ACTIVE",
      hexBackgroundColor: card.wallet.google.backgroundColor,
      cardTitle: {
        defaultValue: { language: "pt", value: card.wallet.google.cardTitle.pt },
        translatedValues: [{ language: "en", value: card.wallet.google.cardTitle.en }],
      },
    });
  });

  it("falls back to the holder's name when the template keeps it off the Google pass", () => {
    const withoutName = {
      ...card,
      fields: card.fields.map((field) =>
        field.source === "profile.displayName"
          ? { ...field, show: { ...field.show, google: false } }
          : field,
      ),
    };
    const built = buildGenericObject({
      ids,
      card: withoutName,
      locale: "pt",
      cardUrl: "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
      logoUrl: "https://cards.cornelder.co.mz/brand/icon.png",
    });
    // A pass needs a header, and the name is public on the card page anyway.
    expect(built.header.defaultValue.value).toBe("Ana Exemplo");
  });

  it("puts the holder's name in the header and the job title under it", () => {
    expect(object.header.defaultValue.value).toBe("Ana Exemplo");
    const jobTitle = card.fields.find((field) => field.source === "profile.jobTitle");
    expect(object.subheader?.defaultValue.value).toBe(jobTitle?.value);
  });

  it("lists the other Google fields as text modules, in template order", () => {
    const expected = fieldsFor(card.fields, "google")
      .filter(
        (field) =>
          field.source !== "profile.displayName" && field.source !== "profile.jobTitle",
      )
      .map((field) => ({ id: field.key, header: field.label, body: field.value }));
    expect(object.textModulesData).toEqual(expected);
  });

  it("carries the card's link as the QR code and as a link", () => {
    expect(object.barcode).toEqual({
      type: "QR_CODE",
      value: "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
    });
    expect(object.linksModuleData.uris[0].uri).toBe(
      "https://cards.cornelder.co.mz/c/ana-exemplo?s=wallet",
    );
  });

  it("shows the logo only from an HTTPS address, which Google can fetch", () => {
    expect(object.logo?.sourceUri.uri).toBe(
      "https://cards.cornelder.co.mz/brand/icon.png",
    );
    const local = buildGenericObject({
      ids,
      card,
      locale: "en",
      cardUrl: "http://localhost:3000/c/ana-exemplo?s=wallet",
      logoUrl: "http://localhost:3000/brand/icon.png",
    });
    expect(local.logo).toBeUndefined();
    expect(local.cardTitle.defaultValue).toEqual({
      language: "en",
      value: card.wallet.google.cardTitle.en,
    });
  });
});

describe("save link", () => {
  it("asks Google to save the existing object by id", () => {
    const claims = saveJwtClaims({
      clientEmail: "wallet@cdm.iam.gserviceaccount.com",
      objectId: `${ISSUER}.card_cmcard0001`,
      origins: ["https://intranet.cornelder.co.mz"],
      now: new Date("2026-12-05T10:00:00Z"),
    });
    expect(claims).toEqual({
      iss: "wallet@cdm.iam.gserviceaccount.com",
      aud: "google",
      typ: "savetowallet",
      iat: 1796464800,
      origins: ["https://intranet.cornelder.co.mz"],
      payload: { genericObjects: [{ id: `${ISSUER}.card_cmcard0001` }] },
    });
  });

  it("opens the signed token on pay.google.com", () => {
    expect(saveUrl("a.b.c")).toBe(`${GOOGLE_SAVE_URL}a.b.c`);
    expect(GOOGLE_SAVE_URL).toBe("https://pay.google.com/gp/v/save/");
  });
});

describe("buildExpiredObject", () => {
  it("keeps only the template's title and colour, so no personal data stays on the phone", () => {
    const ids = googleWalletIds(ISSUER, "cmcard0001");
    const expired = buildExpiredObject({
      ids,
      wallet: DEFAULT_CARD_TEMPLATE.wallet,
      locale: "pt",
    });
    const title = DEFAULT_CARD_TEMPLATE.wallet.google.cardTitle;
    expect(expired).toEqual({
      id: ids.objectId,
      classId: ids.classId,
      state: "EXPIRED",
      cardTitle: {
        defaultValue: { language: "pt", value: title.pt },
        translatedValues: [{ language: "en", value: title.en }],
      },
      header: {
        defaultValue: { language: "pt", value: title.pt },
        translatedValues: [{ language: "en", value: title.en }],
      },
      hexBackgroundColor: DEFAULT_CARD_TEMPLATE.wallet.google.backgroundColor,
      textModulesData: [],
    });
  });
});
