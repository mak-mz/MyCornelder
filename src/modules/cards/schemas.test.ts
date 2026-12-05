import { describe, expect, it } from "vitest";
import {
  type FieldDef,
  brandSchema,
  fieldsSchema,
  mergeOverrides,
  qrSchema,
  walletSchema,
} from "./schemas";

const show = { web: true, vcard: true, appleFront: false, appleBack: true, google: true };

function field(overrides: Partial<FieldDef> = {}): FieldDef {
  return {
    key: "jobTitle",
    source: "profile.jobTitle",
    type: "text",
    label: { pt: "Cargo", en: "Job title" },
    edit: "locked",
    required: false,
    show,
    ...overrides,
  };
}

describe("fieldsSchema", () => {
  it("accepts an ordered list of valid fields", () => {
    const result = fieldsSchema.safeParse([
      field({ key: "displayName", source: "profile.displayName", required: true }),
      field(),
    ]);
    expect(result.success).toBe(true);
  });

  it("rejects duplicate keys", () => {
    const result = fieldsSchema.safeParse([field(), field()]);
    expect(result.success).toBe(false);
  });

  it("rejects a source that is not on the allow-list", () => {
    const result = fieldsSchema.safeParse([
      field({ source: "user.passwordHash" as FieldDef["source"] }),
    ]);
    expect(result.success).toBe(false);
  });

  it("rejects keys that are not simple identifiers", () => {
    const result = fieldsSchema.safeParse([field({ key: "job title" })]);
    expect(result.success).toBe(false);
  });

  it("requires a default value for a locked custom field", () => {
    const locked = field({ key: "website", source: "custom", type: "url" });
    expect(fieldsSchema.safeParse([locked]).success).toBe(false);
    expect(
      fieldsSchema.safeParse([{ ...locked, defaultValue: "https://www.cornelder.co.mz" }])
        .success,
    ).toBe(true);
  });

  it("allows a default value only on custom fields", () => {
    const result = fieldsSchema.safeParse([field({ defaultValue: "Gestor" })]);
    expect(result.success).toBe(false);
  });

  it("ties a privacy flag only to the mobile phone", () => {
    const tied = field({
      key: "mobilePhone",
      source: "profile.mobilePhone",
      type: "phone",
      privacy: "showMobilePhone",
    });
    expect(fieldsSchema.safeParse([tied]).success).toBe(true);
    expect(fieldsSchema.safeParse([{ ...tied, privacy: "showBirthday" }]).success).toBe(
      false,
    );
  });

  it("caps the number of fields", () => {
    const many = Array.from({ length: 31 }, (_, i) =>
      field({ key: `extra${i}`, source: "custom", edit: "employee" }),
    );
    expect(fieldsSchema.safeParse(many).success).toBe(false);
  });
});

describe("brandSchema", () => {
  const brand = {
    primaryColor: "#2E2E6F",
    accentColor: "#FF9012",
    textColor: "#1F140F",
    backgroundColor: "#FFFFFF",
    font: "dax",
    corner: "rounded",
  };

  it("accepts Cornelder colours", () => {
    expect(brandSchema.safeParse(brand).success).toBe(true);
  });

  it("normalises colours to upper case", () => {
    const parsed = brandSchema.parse({ ...brand, primaryColor: "#2e2e6f" });
    expect(parsed.primaryColor).toBe("#2E2E6F");
  });

  it("rejects colours that are not #RRGGBB", () => {
    expect(brandSchema.safeParse({ ...brand, accentColor: "orange" }).success).toBe(
      false,
    );
    expect(brandSchema.safeParse({ ...brand, accentColor: "#F90" }).success).toBe(false);
  });

  it("rejects text that is unreadable on the background", () => {
    const result = brandSchema.safeParse({ ...brand, textColor: "#EEEEEE" });
    expect(result.success).toBe(false);
  });

  it("rejects fonts outside the approved list", () => {
    expect(brandSchema.safeParse({ ...brand, font: "comic-sans" }).success).toBe(false);
  });
});

describe("walletSchema", () => {
  const wallet = {
    apple: {
      backgroundColor: "#2E2E6F",
      foregroundColor: "#FFFFFF",
      labelColor: "#FF9012",
    },
    google: {
      backgroundColor: "#2E2E6F",
      cardTitle: { pt: "Cornelder", en: "Cornelder" },
    },
  };

  it("accepts a complete wallet design", () => {
    expect(walletSchema.safeParse(wallet).success).toBe(true);
  });

  it("rejects foreground text that is unreadable on the pass", () => {
    const result = walletSchema.safeParse({
      ...wallet,
      apple: { ...wallet.apple, foregroundColor: "#33337A" },
    });
    expect(result.success).toBe(false);
  });
});

describe("qrSchema", () => {
  const qr = {
    foregroundColor: "#2E2E6F",
    backgroundColor: "#FFFFFF",
    withLogo: false,
    errorCorrection: "M",
  };

  it("accepts a plain QR style", () => {
    expect(qrSchema.safeParse(qr).success).toBe(true);
  });

  it("requires high error correction when a logo covers the centre", () => {
    expect(qrSchema.safeParse({ ...qr, withLogo: true }).success).toBe(false);
    expect(
      qrSchema.safeParse({ ...qr, withLogo: true, errorCorrection: "H" }).success,
    ).toBe(true);
  });

  it("rejects low-contrast codes that cameras cannot read", () => {
    expect(qrSchema.safeParse({ ...qr, foregroundColor: "#DDDDDD" }).success).toBe(false);
  });
});

describe("fieldsSchema source rules", () => {
  it("forces the mobile phone to follow the employee's privacy choice", () => {
    const unguarded = field({
      key: "mobilePhone",
      source: "profile.mobilePhone",
      type: "phone",
    });
    expect(fieldsSchema.safeParse([unguarded]).success).toBe(false);
  });

  it("rejects a privacy flag on any other source", () => {
    expect(fieldsSchema.safeParse([field({ privacy: "showMobilePhone" })]).success).toBe(
      false,
    );
  });

  it("keeps profile, account and organisation fields locked", () => {
    for (const source of [
      "profile.displayName",
      "user.email",
      "department.name",
    ] as const) {
      const type = source === "user.email" ? "email" : "text";
      const editable = field({ key: "f", source, type, edit: "employee" });
      expect(fieldsSchema.safeParse([editable]).success).toBe(false);
    }
  });

  it("requires the type that matches the source", () => {
    const emailAsText = field({ key: "email", source: "user.email", type: "text" });
    expect(fieldsSchema.safeParse([emailAsText]).success).toBe(false);
  });

  it("rejects keys that shadow object built-ins", () => {
    for (const key of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      const custom = field({ key, source: "custom", edit: "employee" });
      expect(fieldsSchema.safeParse([custom]).success).toBe(false);
    }
  });

  it("rejects control characters in a default value", () => {
    const custom = field({
      key: "slogan",
      source: "custom",
      defaultValue: "Porto\r\nTEL:+258000",
    });
    expect(fieldsSchema.safeParse([custom]).success).toBe(false);
  });
});

describe("fieldsSchema duplicate sources", () => {
  it("rejects the same profile source twice", () => {
    const twice = [field(), field({ key: "jobTitle2" })];
    expect(fieldsSchema.safeParse(twice).success).toBe(false);
  });

  it("allows several custom fields", () => {
    const customs = [
      field({ key: "a", source: "custom", edit: "employee" }),
      field({ key: "b", source: "custom", edit: "employee" }),
    ];
    expect(fieldsSchema.safeParse(customs).success).toBe(true);
  });
});

describe("media ids", () => {
  it("accept only cuid-shaped ids", () => {
    const brand = {
      primaryColor: "#2E2E6F",
      accentColor: "#FF9012",
      textColor: "#1F140F",
      backgroundColor: "#FFFFFF",
      font: "dax",
      corner: "rounded",
    };
    expect(
      brandSchema.safeParse({ ...brand, logoMediaId: "cm4x1k2p30000abcd1234efgh" })
        .success,
    ).toBe(true);
    expect(
      brandSchema.safeParse({ ...brand, logoMediaId: "../documents/secret" }).success,
    ).toBe(false);
  });
});

describe("mergeOverrides", () => {
  const fields: FieldDef[] = [
    field({ key: "displayName", source: "profile.displayName", required: true }),
    field({ key: "linkedin", source: "custom", type: "url", edit: "employee" }),
    field({ key: "officePhone", source: "custom", type: "phone", edit: "employee" }),
    field({ key: "slogan", source: "custom", edit: "employee", required: true }),
    field({ key: "costCentre", source: "custom", edit: "admin" }),
  ];
  const existing = { costCentre: "CC-12", slogan: "Sempre a navegar" };

  it("applies only the keys the employee may edit and keeps the rest", () => {
    const result = mergeOverrides({
      raw: {
        linkedin: "https://linkedin.com/in/ana",
        displayName: "Hacked",
        costCentre: "X",
      },
      existing,
      fields,
      editor: "employee",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        costCentre: "CC-12",
        slogan: "Sempre a navegar",
        linkedin: "https://linkedin.com/in/ana",
      },
    });
  });

  it("lets an administrator edit admin and employee fields", () => {
    const result = mergeOverrides({
      raw: { costCentre: "CC-99", linkedin: "" },
      existing,
      fields,
      editor: "admin",
    });
    expect(result).toEqual({
      ok: true,
      value: { costCentre: "CC-99", slogan: "Sempre a navegar", linkedin: "" },
    });
  });

  it("drops saved keys whose field left the template", () => {
    const result = mergeOverrides({
      raw: {},
      existing: { ...existing, oldField: "x" },
      fields,
      editor: "employee",
    });
    expect(result.ok && "oldField" in result.value).toBe(false);
  });

  it("trims values and does not change its inputs", () => {
    const raw = { officePhone: "  +258 23 555 014 " };
    const saved = { ...existing };
    const result = mergeOverrides({ raw, existing: saved, fields, editor: "employee" });
    expect(result.ok && result.value.officePhone).toBe("+258 23 555 014");
    expect(raw.officePhone).toBe("  +258 23 555 014 ");
    expect(saved).toEqual(existing);
  });

  it("refuses to clear a required field", () => {
    const result = mergeOverrides({
      raw: { slogan: "  " },
      existing,
      fields,
      editor: "employee",
    });
    expect(result).toEqual({ ok: false, errors: { slogan: "required" } });
  });

  it("reports invalid values by key", () => {
    const result = mergeOverrides({
      raw: { linkedin: "javascript:alert(1)", officePhone: "((((((" },
      existing,
      fields,
      editor: "employee",
    });
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(Object.keys(result.errors).sort()).toEqual(["linkedin", "officePhone"]);
  });

  it("rejects line breaks that would inject vCard properties", () => {
    const result = mergeOverrides({
      raw: { slogan: "Olá\r\nURL:https://evil.example" },
      existing,
      fields,
      editor: "employee",
    });
    expect(result).toEqual({ ok: false, errors: { slogan: "invalid_chars" } });
  });

  it("accepts only https links without credentials", () => {
    const tryLink = (linkedin: string) =>
      mergeOverrides({ raw: { linkedin }, existing, fields, editor: "employee" }).ok;
    expect(tryLink("https://linkedin.com/in/ana")).toBe(true);
    expect(tryLink("http://linkedin.com/in/ana")).toBe(false);
    expect(tryLink("https://cornelder.co.mz@evil.example/")).toBe(false);
  });

  it("ignores inherited object keys in the input", () => {
    const result = mergeOverrides({
      raw: {},
      existing,
      fields: [field({ key: "toString", source: "custom", edit: "employee" })],
      editor: "employee",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects input that is not an object of strings", () => {
    expect(mergeOverrides({ raw: "nope", existing, fields, editor: "employee" }).ok).toBe(
      false,
    );
    expect(
      mergeOverrides({ raw: { linkedin: 42 }, existing, fields, editor: "employee" }).ok,
    ).toBe(false);
  });

  it("rejects values longer than 200 characters", () => {
    const linkedin = `https://example.com/${"a".repeat(200)}`;
    expect(
      mergeOverrides({ raw: { linkedin }, existing, fields, editor: "employee" }).ok,
    ).toBe(false);
  });

  it("drops saved values of fields that are now locked", () => {
    const locked = fields.map((f) =>
      f.key === "slogan"
        ? { ...f, edit: "locked" as const, defaultValue: "Porto da Beira" }
        : f,
    );
    const result = mergeOverrides({ raw: {}, existing, fields: locked, editor: "admin" });
    expect(result.ok && "slogan" in result.value).toBe(false);
  });

  it("drops saved values that no longer fit the field's type", () => {
    const result = mergeOverrides({
      raw: {},
      existing: { ...existing, linkedin: "javascript:alert(1)" },
      fields,
      editor: "employee",
    });
    expect(result.ok && "linkedin" in result.value).toBe(false);
  });

  it("rejects bidi and zero-width characters", () => {
    const result = mergeOverrides({
      raw: { slogan: "Olá\u202Eabc" },
      existing,
      fields,
      editor: "employee",
    });
    expect(result).toEqual({ ok: false, errors: { slogan: "invalid_chars" } });
  });
});
