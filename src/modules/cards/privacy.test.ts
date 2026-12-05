import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { fieldsFor, isPubliclyVisible, publicFields } from "./privacy";
import { type CardSourceData, resolveCard } from "./resolve";

const source: CardSourceData = {
  profile: {
    displayName: "Ana Machava",
    firstName: "Ana",
    lastName: "Machava",
    jobTitle: "Gestora de Operações",
    mobilePhone: "+258 84 555 0142",
    phoneExt: "2214",
  },
  user: { email: "a.machava@cornelder.co.mz" },
  department: { name: "Terminal de Contentores" },
  location: { name: "Beira" },
};

const resolved = resolveCard({
  source,
  fields: DEFAULT_CARD_TEMPLATE.fields,
  overrides: {},
  locale: "pt",
}).fields;

const keys = (list: readonly { key: string }[]): string[] =>
  list.map((field) => field.key);

describe("publicFields", () => {
  it("hides the mobile phone when the employee keeps it private", () => {
    expect(keys(publicFields(resolved, { showMobilePhone: false }))).not.toContain(
      "mobilePhone",
    );
  });

  it("shows the mobile phone when the employee allows it", () => {
    expect(keys(publicFields(resolved, { showMobilePhone: true }))).toContain(
      "mobilePhone",
    );
  });

  it("keeps every field that no privacy flag guards", () => {
    const shown = keys(publicFields(resolved, { showMobilePhone: false }));
    expect(shown).toEqual(keys(resolved).filter((key) => key !== "mobilePhone"));
  });
});

describe("fieldsFor", () => {
  it("keeps the fields placed on a surface", () => {
    expect(keys(fieldsFor(resolved, "appleFront"))).toEqual(["displayName", "jobTitle"]);
    expect(keys(fieldsFor(resolved, "vcard"))).not.toContain("location");
    expect(keys(fieldsFor(resolved, "google"))).not.toContain("phoneExt");
  });
});

describe("isPubliclyVisible", () => {
  const active = {
    status: "ACTIVE" as const,
    publishConsentAt: new Date("2026-12-01T10:00:00Z"),
    userId: "u1",
    holderActive: true,
  };

  it("is true only for an active card with consent and an active holder", () => {
    expect(isPubliclyVisible(active)).toBe(true);
  });

  it("is false for draft, suspended and revoked cards", () => {
    for (const status of ["DRAFT", "SUSPENDED", "REVOKED"] as const) {
      expect(isPubliclyVisible({ ...active, status })).toBe(false);
    }
  });

  it("is false without the employee's consent", () => {
    expect(isPubliclyVisible({ ...active, publishConsentAt: null })).toBe(false);
  });

  it("is false once the account is deleted or no longer active", () => {
    expect(isPubliclyVisible({ ...active, userId: null })).toBe(false);
    expect(isPubliclyVisible({ ...active, holderActive: false })).toBe(false);
  });
});
