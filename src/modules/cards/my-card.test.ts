import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { consentChange, editableFields, emailSignature } from "./my-card";
import type { FieldDef } from "./schemas";

const NOW = new Date("2026-12-04T12:00:00Z");
const EARLIER = new Date("2026-12-01T09:00:00Z");

describe("editableFields", () => {
  it("lists only the custom fields the employee may change", () => {
    expect(
      editableFields(DEFAULT_CARD_TEMPLATE.fields).map((field) => field.key),
    ).toEqual(["linkedin"]);
  });

  it("leaves out admin-only and locked fields", () => {
    const adminOnly: FieldDef = {
      ...DEFAULT_CARD_TEMPLATE.fields.find((field) => field.key === "linkedin")!,
      key: "office",
      edit: "admin",
    };
    expect(editableFields([adminOnly])).toEqual([]);
  });
});

describe("consentChange", () => {
  it("publishes a draft card: consent recorded, card active", () => {
    expect(
      consentChange({ status: "DRAFT", publishConsentAt: null }, true, NOW, []),
    ).toEqual({ ok: true, value: { status: "ACTIVE", publishConsentAt: NOW } });
  });

  it("leaves an already published card and its consent date as they are", () => {
    expect(
      consentChange({ status: "ACTIVE", publishConsentAt: EARLIER }, true, NOW, []),
    ).toEqual({ ok: true, unchanged: true });
  });

  it("does nothing when consent is withdrawn twice", () => {
    expect(
      consentChange({ status: "ACTIVE", publishConsentAt: null }, false, NOW, []),
    ).toEqual({ ok: true, unchanged: true });
  });

  it("will not publish while a required field is empty", () => {
    expect(
      consentChange({ status: "DRAFT", publishConsentAt: null }, true, NOW, [
        "displayName",
      ]),
    ).toEqual({ ok: false, error: "missing_required" });
  });

  it("leaves suspended and revoked cards to administrators", () => {
    for (const status of ["SUSPENDED", "REVOKED"] as const) {
      expect(consentChange({ status, publishConsentAt: null }, true, NOW, [])).toEqual({
        ok: false,
        error: "not_publishable",
      });
    }
  });

  it("withdraws consent without writing the status, so an admin's suspension stays", () => {
    for (const status of ["ACTIVE", "SUSPENDED"] as const) {
      expect(
        consentChange({ status, publishConsentAt: EARLIER }, false, NOW, []),
      ).toEqual({ ok: true, value: { publishConsentAt: null } });
    }
  });
});

describe("emailSignature", () => {
  const input = {
    name: "Ana Machava",
    title: "Directora de Recursos Humanos",
    department: "Direcção de Recursos Humanos",
    organisation: "Cornelder de Moçambique",
    cardUrl: "https://cards.cornelder.co.mz/c/ana-machava",
    linkLabel: "O meu cartão digital",
    colour: "#2E2E6F",
  };

  it("gives an HTML snippet and a plain-text one with the card link", () => {
    const signature = emailSignature(input);
    expect(signature.html).toContain("Ana Machava");
    expect(signature.html).toContain(
      'href="https://cards.cornelder.co.mz/c/ana-machava"',
    );
    expect(signature.html).toContain("#2E2E6F");
    expect(signature.text).toBe(
      [
        "Ana Machava",
        "Directora de Recursos Humanos",
        "Direcção de Recursos Humanos",
        "Cornelder de Moçambique",
        "O meu cartão digital: https://cards.cornelder.co.mz/c/ana-machava",
      ].join("\n"),
    );
  });

  it("leaves out lines it has no value for", () => {
    const signature = emailSignature({
      ...input,
      title: undefined,
      department: undefined,
    });
    expect(signature.text.split("\n")).toHaveLength(3);
    expect(signature.html).not.toContain("undefined");
  });

  it("escapes HTML in every value", () => {
    const signature = emailSignature({ ...input, name: 'Ana <img src=x onerror="1">' });
    expect(signature.html).not.toContain("<img");
    expect(signature.html).toContain("Ana &lt;img src=x onerror=&quot;1&quot;&gt;");
  });

  it("refuses a link that is not http(s) and a colour that is not hex", () => {
    expect(() => emailSignature({ ...input, cardUrl: "javascript:alert(1)" })).toThrow();
    expect(() => emailSignature({ ...input, colour: "red;background:url(x)" })).toThrow();
  });
});
