import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { type CardSourceData, resolveCard } from "./resolve";
import type { FieldDef } from "./schemas";

const source: CardSourceData = {
  profile: {
    displayName: "Ana Machava",
    firstName: "Ana",
    lastName: "Machava",
    jobTitle: "Gestora de Operações do Terminal",
    mobilePhone: "+258 84 555 0142",
    phoneExt: "2214",
  },
  user: { email: "a.machava@cornelder.co.mz" },
  department: { name: "Terminal de Contentores" },
  location: { name: "Beira" },
};

const fields = DEFAULT_CARD_TEMPLATE.fields;

function keys(card: ReturnType<typeof resolveCard>): string[] {
  return card.fields.map((field) => field.key);
}

describe("resolveCard", () => {
  it("takes each value from its source, in template order", () => {
    const card = resolveCard({ source, fields, overrides: {}, locale: "pt" });
    expect(keys(card)).toEqual([
      "displayName",
      "jobTitle",
      "department",
      "email",
      "mobilePhone",
      "phoneExt",
      "location",
      "website",
    ]);
    const byKey = new Map(card.fields.map((field) => [field.key, field]));
    expect(byKey.get("email")?.value).toBe("a.machava@cornelder.co.mz");
    expect(byKey.get("department")?.value).toBe("Terminal de Contentores");
    expect(byKey.get("website")?.value).toBe("https://www.cornelder.co.mz");
  });

  it("labels fields in the requested language", () => {
    const pt = resolveCard({ source, fields, overrides: {}, locale: "pt" });
    const en = resolveCard({ source, fields, overrides: {}, locale: "en" });
    expect(pt.fields[1].label).toBe("Cargo");
    expect(en.fields[1].label).toBe("Job title");
  });

  it("uses overrides for custom fields", () => {
    const card = resolveCard({
      source,
      fields,
      overrides: { linkedin: "https://linkedin.com/in/ana-machava" },
      locale: "pt",
    });
    expect(card.fields.find((field) => field.key === "linkedin")?.value).toBe(
      "https://linkedin.com/in/ana-machava",
    );
  });

  it("never lets an override replace profile, account or organisation data", () => {
    const card = resolveCard({
      source,
      fields,
      overrides: { displayName: "Someone Else", email: "x@evil.example" },
      locale: "pt",
    });
    expect(card.fields[0].value).toBe("Ana Machava");
    expect(card.fields.find((field) => field.key === "email")?.value).toBe(
      "a.machava@cornelder.co.mz",
    );
  });

  it("lets an override replace a custom default, and an empty override clear it", () => {
    const editableSite: FieldDef = {
      ...fields.find((field) => field.key === "website")!,
      edit: "admin",
    };
    const withSite = resolveCard({
      source,
      fields: [editableSite],
      overrides: { website: "https://www.cornelder.co.mz/beira" },
      locale: "pt",
    });
    expect(withSite.fields[0].value).toBe("https://www.cornelder.co.mz/beira");
    const cleared = resolveCard({
      source,
      fields: [editableSite],
      overrides: { website: "" },
      locale: "pt",
    });
    expect(cleared.fields).toEqual([]);
  });

  it("leaves out empty values and reports missing required fields", () => {
    const card = resolveCard({
      source: {
        ...source,
        profile: { ...source.profile, jobTitle: null, mobilePhone: "  " },
        department: null,
      },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(keys(card)).not.toContain("jobTitle");
    expect(keys(card)).not.toContain("mobilePhone");
    expect(keys(card)).not.toContain("department");
    expect(card.missingRequired).toEqual([]);

    const nameless = resolveCard({
      source: { ...source, profile: { ...source.profile, displayName: "" } },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(nameless.missingRequired).toEqual(["displayName"]);
  });

  it("strips control characters and trims values taken from the profile", () => {
    const card = resolveCard({
      source: {
        ...source,
        profile: { ...source.profile, jobTitle: "  Gestora\r\nTEL:+1 555 0100 " },
      },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(card.fields[1].value).toBe("Gestora TEL:+1 555 0100");
  });

  it("caps very long profile values", () => {
    const card = resolveCard({
      source: { ...source, profile: { ...source.profile, jobTitle: "x".repeat(500) } },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(card.fields[1].value).toHaveLength(200);
  });

  it("carries type, source, privacy and placement for later filters", () => {
    const card = resolveCard({ source, fields, overrides: {}, locale: "pt" });
    const mobile = card.fields.find((field) => field.key === "mobilePhone");
    expect(mobile).toMatchObject({
      source: "profile.mobilePhone",
      type: "phone",
      privacy: "showMobilePhone",
      show: { web: true, vcard: true },
    });
  });

  it("does not change its inputs", () => {
    const overrides = { linkedin: "https://linkedin.com/in/ana" };
    const snapshot = JSON.stringify({ source, fields, overrides });
    resolveCard({ source, fields, overrides, locale: "pt" });
    expect(JSON.stringify({ source, fields, overrides })).toBe(snapshot);
  });

  it("drops a stored value that no longer fits its field's type", () => {
    const linkField: FieldDef = {
      key: "portfolio",
      source: "custom",
      type: "url",
      label: { pt: "Portefólio", en: "Portfolio" },
      edit: "employee",
      required: false,
      show: { web: true, vcard: true, appleFront: false, appleBack: true, google: true },
    };
    const card = resolveCard({
      source,
      fields: [linkField],
      overrides: { portfolio: "javascript:alert(1)" },
      locale: "pt",
    });
    expect(card.fields).toEqual([]);
    expect(card.invalid).toEqual(["portfolio"]);
  });

  it("drops a profile value that fails its type", () => {
    const card = resolveCard({
      source: {
        ...source,
        profile: { ...source.profile, mobilePhone: "call reception" },
      },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(keys(card)).not.toContain("mobilePhone");
    expect(card.invalid).toEqual(["mobilePhone"]);
  });

  it("ignores an old override once the field is locked", () => {
    const card = resolveCard({
      source,
      fields,
      overrides: { website: "https://old.example" },
      locale: "pt",
    });
    expect(card.fields.find((field) => field.key === "website")?.value).toBe(
      "https://www.cornelder.co.mz",
    );
  });

  it("strips bidi and zero-width characters that could spoof a name", () => {
    const card = resolveCard({
      source: {
        ...source,
        profile: { ...source.profile, displayName: "Ana\u202E\u200B Machava\u0085" },
      },
      fields,
      overrides: {},
      locale: "pt",
    });
    expect(card.fields[0].value).toBe("Ana Machava");
  });

  it("never cuts a character in half when capping", () => {
    const card = resolveCard({
      source: {
        ...source,
        profile: { ...source.profile, jobTitle: "a" + "😀".repeat(300) },
      },
      fields,
      overrides: {},
      locale: "pt",
    });
    const value = card.fields[1].value;
    // A lone surrogate does not survive a UTF-8 round trip.
    expect(Buffer.from(value, "utf8").toString("utf8")).toBe(value);
    expect([...value]).toHaveLength(200);
  });
});
