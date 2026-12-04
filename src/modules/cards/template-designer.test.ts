import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import type { FieldDef } from "./schemas";
import {
  type TemplateDraft,
  addField,
  assignmentConflict,
  availableSources,
  defaultChangeError,
  draftFromRecord,
  moveField,
  parseTemplateDraft,
  qrFrameText,
  removeField,
  sampleRecord,
  updateField,
  validateDraft,
} from "./template-designer";
import { resolveRecord } from "./view";

const DRAFT: TemplateDraft = {
  name: "Cornelder (padrão)",
  isDefault: true,
  departmentId: null,
  locationId: null,
  ...DEFAULT_CARD_TEMPLATE,
  fields: [...DEFAULT_CARD_TEMPLATE.fields],
};

describe("validateDraft and parseTemplateDraft", () => {
  it("accepts the default template and round-trips it through JSON", () => {
    expect(parseTemplateDraft(JSON.stringify(DRAFT))).toEqual({ ok: true, value: DRAFT });
  });

  it("reports schema errors by path, with the schema's codes", () => {
    const result = validateDraft({
      ...DRAFT,
      name: "",
      brand: { ...DRAFT.brand, textColor: "#FFFFFF" },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors["brand.textColor"]).toBe("low_contrast");
    expect(result.errors.name).toBe("invalid");
  });

  it("refuses malformed JSON and oversized drafts", () => {
    expect(parseTemplateDraft("{not json")).toEqual({
      ok: false,
      errors: { _form: "invalid_json" },
    });
    expect(parseTemplateDraft(`"${"x".repeat(70_000)}"`)).toEqual({
      ok: false,
      errors: { _form: "too_large" },
    });
  });
});

describe("field list", () => {
  const fields = DEFAULT_CARD_TEMPLATE.fields;

  it("moves a field up or down without changing the input", () => {
    const moved = moveField(fields, 1, -1);
    expect(moved.map((field) => field.key).slice(0, 2)).toEqual([
      fields[1].key,
      fields[0].key,
    ]);
    expect(fields[0].key).toBe(DEFAULT_CARD_TEMPLATE.fields[0].key);
    expect(moveField(fields, 0, -1)).toEqual(fields);
    expect(moveField(fields, fields.length - 1, 1)).toEqual(fields);
  });

  it("removes a field", () => {
    expect(removeField(fields, 0)).toHaveLength(fields.length - 1);
  });

  it("adds a custom field with a unique key that passes the schema", () => {
    const once = addField(fields, "custom");
    const twice = addField(once, "custom");
    const added = twice.slice(-2);
    expect(new Set(added.map((field) => field.key)).size).toBe(2);
    expect(validateDraft({ ...DRAFT, fields: twice }).ok).toBe(true);
  });

  it("adds a profile field locked, with its type and privacy tie", () => {
    const withoutMobile = fields.filter(
      (field) => field.source !== "profile.mobilePhone",
    );
    const added = addField(withoutMobile, "profile.mobilePhone").at(-1) as FieldDef;
    expect(added).toMatchObject({
      source: "profile.mobilePhone",
      type: "phone",
      edit: "locked",
      privacy: "showMobilePhone",
    });
    expect(validateDraft({ ...DRAFT, fields: [...withoutMobile, added] }).ok).toBe(true);
  });

  it("offers only sources not yet on the template, and custom always", () => {
    const sources = availableSources(fields);
    expect(sources).toContain("custom");
    for (const field of fields.filter((entry) => entry.source !== "custom")) {
      expect(sources).not.toContain(field.source);
    }
  });

  it("updates one field by index", () => {
    const updated = updateField(fields, 0, { required: false });
    expect(updated[0].required).toBe(false);
    expect(fields[0].required).toBe(DEFAULT_CARD_TEMPLATE.fields[0].required);
  });
});

describe("assignmentConflict", () => {
  const others = [
    { id: "t2", name: "Operações", departmentId: "dep-ops", locationId: null },
    { id: "t3", name: "Beira", departmentId: null, locationId: "loc-beira" },
  ];

  it("names another template with the same department and location", () => {
    expect(
      assignmentConflict({ id: "t1", departmentId: "dep-ops", locationId: null }, others),
    ).toBe("Operações");
  });

  it("allows a different combination, and ignores the template itself", () => {
    expect(
      assignmentConflict(
        { id: "t1", departmentId: "dep-ops", locationId: "loc-beira" },
        others,
      ),
    ).toBeNull();
    expect(
      assignmentConflict({ id: "t2", departmentId: "dep-ops", locationId: null }, others),
    ).toBeNull();
  });

  it("never conflicts when the template has no assignment", () => {
    expect(
      assignmentConflict({ id: "t1", departmentId: null, locationId: null }, others),
    ).toBeNull();
  });
});

describe("defaultChangeError", () => {
  it("keeps a default: the default template cannot simply stop being one", () => {
    expect(defaultChangeError({ isDefault: true, archived: false }, false)).toBe(
      "keep_default",
    );
  });

  it("refuses to make an archived template the default", () => {
    expect(defaultChangeError({ isDefault: false, archived: true }, true)).toBe(
      "archived_default",
    );
  });

  it("allows the other changes", () => {
    expect(defaultChangeError({ isDefault: false, archived: false }, true)).toBeNull();
    expect(defaultChangeError({ isDefault: true, archived: false }, true)).toBeNull();
  });
});

describe("sampleRecord", () => {
  it("shows a sample person on the draft, in the draft's colours", () => {
    const draft = { ...DRAFT, brand: { ...DRAFT.brand, primaryColor: "#123456" } };
    const resolved = resolveRecord(sampleRecord(draft, "Ana Exemplo"), "pt");
    expect(resolved?.card.brand.primaryColor).toBe("#123456");
    expect(
      resolved?.card.fields.find((field) => field.source === "profile.displayName")
        ?.value,
    ).toBe("Ana Exemplo");
  });
});

describe("draftFromRecord", () => {
  const record = {
    name: "Operações",
    isDefault: false,
    departmentId: "cmdepops01",
    locationId: null,
    ...DEFAULT_CARD_TEMPLATE,
  };

  it("turns a stored template into a draft", () => {
    expect(draftFromRecord(record)).toEqual({
      draft: { ...record, fields: [...DEFAULT_CARD_TEMPLATE.fields] },
      repaired: [],
    });
  });

  it("replaces a broken part with the Cornelder design and says which", () => {
    const { draft, repaired } = draftFromRecord({
      ...record,
      brand: { primaryColor: 1 },
    });
    expect(repaired).toEqual(["brand"]);
    expect(draft.brand).toEqual(DEFAULT_CARD_TEMPLATE.brand);
    expect(validateDraft(draft).ok).toBe(true);
  });
});

describe("qrFrameText", () => {
  const qr = {
    ...DEFAULT_CARD_TEMPLATE.qr,
    frameText: { pt: "Guarde o contacto", en: "Save my contact" },
  };

  it("returns the frame text in the viewer's locale", () => {
    expect(qrFrameText(qr, "pt")).toBe("Guarde o contacto");
    expect(qrFrameText(qr, "en")).toBe("Save my contact");
  });

  it("returns null when the template has no frame text", () => {
    expect(
      qrFrameText({ ...DEFAULT_CARD_TEMPLATE.qr, frameText: undefined }, "pt"),
    ).toBeNull();
  });

  it("returns null for stored QR settings that fail validation", () => {
    expect(qrFrameText({ frameText: { pt: "x".repeat(99), en: "y" } }, "pt")).toBeNull();
    expect(qrFrameText(null, "en")).toBeNull();
  });
});

describe("unsafe characters in template text", () => {
  it("refuses bidi overrides and zero-width characters in names, labels and titles", () => {
    const spoof = "Ana\u202Eexe";
    const result = validateDraft({
      ...DRAFT,
      name: `Modelo${"\u200B"}`,
      fields: DRAFT.fields.map((field, index) =>
        index === 0 ? { ...field, label: { ...field.label, pt: spoof } } : field,
      ),
      wallet: {
        ...DRAFT.wallet,
        google: { ...DRAFT.wallet.google, cardTitle: { pt: spoof, en: "Card" } },
      },
      qr: { ...DRAFT.qr, frameText: { pt: "Ok", en: spoof } },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toMatchObject({
      name: "invalid_chars",
      "fields.0.label.pt": "invalid_chars",
      "wallet.google.cardTitle.pt": "invalid_chars",
      "qr.frameText.en": "invalid_chars",
    });
  });
});
