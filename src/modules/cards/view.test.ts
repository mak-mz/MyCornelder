import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { type CardRecord, resolveRecord, toPublicCard } from "./view";

const record: CardRecord = {
  id: "card_1",
  slug: "ana-machava",
  status: "ACTIVE",
  publishConsentAt: new Date("2026-12-01T10:00:00Z"),
  userId: "u1",
  updatedAt: new Date("2026-12-02T10:00:00Z"),
  overrides: { linkedin: "https://linkedin.com/in/ana-machava" },
  template: {
    brand: DEFAULT_CARD_TEMPLATE.brand,
    fields: DEFAULT_CARD_TEMPLATE.fields,
    qr: DEFAULT_CARD_TEMPLATE.qr,
    wallet: DEFAULT_CARD_TEMPLATE.wallet,
  },
  user: {
    email: "a.machava@cornelder.co.mz",
    status: "ACTIVE",
    deletedAt: null,
    profile: {
      displayName: "Ana Machava",
      firstName: "Ana",
      lastName: "Machava",
      jobTitle: "Gestora de Operações",
      mobilePhone: "+258 84 555 0142",
      phoneExt: "2214",
      showMobilePhone: false,
      photoKey: "m1abc",
      department: { name: "Terminal de Contentores" },
      location: { name: "Beira" },
    },
  },
};

describe("toPublicCard", () => {
  it("builds the public view of a visible card", () => {
    const card = toPublicCard(record, "pt");
    expect(card).not.toBeNull();
    expect(card).toMatchObject({
      id: "card_1",
      slug: "ana-machava",
      ownerId: "u1",
      names: { firstName: "Ana", lastName: "Machava" },
      privacy: { showMobilePhone: false },
      photoKey: "m1abc",
      revision: record.updatedAt,
    });
    expect(card?.brand.primaryColor).toBe("#2E2E6F");
  });

  it("applies the employee's privacy choices to the fields it returns", () => {
    const hidden = toPublicCard(record, "pt");
    expect(hidden?.fields.map((field) => field.key)).not.toContain("mobilePhone");
    const shown = toPublicCard(
      {
        ...record,
        user: {
          ...record.user!,
          profile: { ...record.user!.profile!, showMobilePhone: true },
        },
      },
      "pt",
    );
    expect(shown?.fields.map((field) => field.key)).toContain("mobilePhone");
  });

  it("labels fields in the requested language", () => {
    expect(toPublicCard(record, "en")?.fields[1].label).toBe("Job title");
  });

  it("is null for cards that are not publicly visible", () => {
    expect(toPublicCard({ ...record, status: "SUSPENDED" }, "pt")).toBeNull();
    expect(toPublicCard({ ...record, publishConsentAt: null }, "pt")).toBeNull();
    expect(toPublicCard({ ...record, userId: null, user: null }, "pt")).toBeNull();
    expect(
      toPublicCard({ ...record, user: { ...record.user!, status: "INACTIVE" } }, "pt"),
    ).toBeNull();
    expect(
      toPublicCard({ ...record, user: { ...record.user!, deletedAt: new Date() } }, "pt"),
    ).toBeNull();
  });

  it("is null when the holder has no profile", () => {
    expect(
      toPublicCard({ ...record, user: { ...record.user!, profile: null } }, "pt"),
    ).toBeNull();
  });

  it("is null when the stored template no longer parses", () => {
    expect(
      toPublicCard(
        { ...record, template: { ...record.template, fields: "broken" } },
        "pt",
      ),
    ).toBeNull();
    expect(
      toPublicCard(
        { ...record, template: { ...record.template, brand: { primaryColor: 1 } } },
        "pt",
      ),
    ).toBeNull();
  });

  it("is null when a required field is empty", () => {
    const nameless = {
      ...record,
      user: { ...record.user!, profile: { ...record.user!.profile!, displayName: " " } },
    };
    expect(toPublicCard(nameless, "pt")).toBeNull();
  });

  it("ignores stored overrides that are not a map of strings", () => {
    const card = toPublicCard({ ...record, overrides: { linkedin: 42 } }, "pt");
    expect(card?.fields.map((field) => field.key)).not.toContain("linkedin");
    expect(toPublicCard({ ...record, overrides: null }, "pt")).not.toBeNull();
  });
});

describe("resolveRecord", () => {
  it("builds the card whatever its status, for the holder's own preview", () => {
    const draft = resolveRecord(
      { ...record, status: "DRAFT", publishConsentAt: null },
      "pt",
    );
    expect(draft?.card.slug).toBe("ana-machava");
    expect(draft?.missingRequired).toEqual([]);
  });

  it("carries the wallet colours for the pass preview", () => {
    expect(resolveRecord(record, "pt")?.card.wallet.apple.backgroundColor).toBe(
      "#2E2E6F",
    );
  });

  it("reports required fields left empty instead of hiding the card", () => {
    const nameless = {
      ...record,
      user: { ...record.user!, profile: { ...record.user!.profile!, displayName: " " } },
    };
    expect(resolveRecord(nameless, "pt")?.missingRequired).toEqual(["displayName"]);
  });

  it("is null when there is no holder or the template does not parse", () => {
    expect(resolveRecord({ ...record, userId: null, user: null }, "pt")).toBeNull();
    expect(
      resolveRecord({ ...record, template: { ...record.template, wallet: {} } }, "pt"),
    ).toBeNull();
  });
});
