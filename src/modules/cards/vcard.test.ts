import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_TEMPLATE } from "./defaults";
import { type CardSourceData, resolveCard } from "./resolve";
import {
  DEFAULT_VCARD_VERSION,
  buildVCard,
  escapeVCardText,
  foldVCardLine,
  vcardFileName,
} from "./vcard";

const source: CardSourceData = {
  profile: {
    displayName: "Ana Machava",
    firstName: "Ana",
    lastName: "Machava",
    jobTitle: "Gestora de Operações, Terminal",
    mobilePhone: "+258 84 555 0142",
    phoneExt: "2214",
  },
  user: { email: "a.machava@cornelder.co.mz" },
  department: { name: "Terminal de Contentores" },
  location: { name: "Beira" },
};

function card(showMobilePhone = true) {
  const resolved = resolveCard({
    source,
    fields: DEFAULT_CARD_TEMPLATE.fields,
    overrides: { linkedin: "https://linkedin.com/in/ana-machava" },
    locale: "pt",
  });
  return {
    id: "card_1",
    names: { firstName: "Ana", lastName: "Machava" },
    fields: resolved.fields,
    privacy: { showMobilePhone },
    organisation: "Cornelder de Moçambique",
    cardUrl: "https://cards.cornelder.co.mz/c/ana-machava",
  };
}

function unfolded(vcard: string): string[] {
  return vcard.replace(/\r\n /g, "").split("\r\n");
}

describe("escapeVCardText", () => {
  it("escapes backslashes, commas, semicolons and line breaks", () => {
    expect(escapeVCardText("a\\b,c;d\ne")).toBe("a\\\\b\\,c\\;d\\ne");
  });
});

describe("foldVCardLine", () => {
  it("leaves short lines alone", () => {
    expect(foldVCardLine("FN:Ana")).toBe("FN:Ana");
  });

  it("folds at 75 octets with CRLF and a space, without splitting a character", () => {
    const line = `NOTE:${"ção".repeat(40)}`;
    const folded = foldVCardLine(line);
    for (const part of folded.split("\r\n")) {
      expect(Buffer.byteLength(part, "utf8")).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});

describe("buildVCard", () => {
  it("writes a vCard 4.0 with CRLF line ends", () => {
    const vcard = buildVCard(card(), "4.0");
    expect(vcard.startsWith("BEGIN:VCARD\r\nVERSION:4.0\r\n")).toBe(true);
    expect(vcard.endsWith("END:VCARD\r\n")).toBe(true);
    expect(vcard.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("maps fields to vCard properties", () => {
    const lines = unfolded(buildVCard(card(), "4.0"));
    expect(lines).toContain("FN:Ana Machava");
    expect(lines).toContain("N:Machava;Ana;;;");
    expect(lines).toContain("TITLE:Gestora de Operações\\, Terminal");
    expect(lines).toContain("ORG:Cornelder de Moçambique;Terminal de Contentores");
    expect(lines).toContain("EMAIL;TYPE=work:a.machava@cornelder.co.mz");
    expect(lines).toContain("TEL;TYPE=cell:+258 84 555 0142");
    expect(lines).toContain("URL:https://linkedin.com/in/ana-machava");
    expect(lines).toContain("URL:https://www.cornelder.co.mz");
    expect(lines).toContain("UID:urn:cornelder-card:card_1");
  });

  it("links back to the live card", () => {
    const lines = unfolded(buildVCard(card(), "4.0"));
    expect(lines).toContain("SOURCE:https://cards.cornelder.co.mz/c/ana-machava");
  });

  it("puts fields with no vCard property in the note, with their labels", () => {
    const lines = unfolded(buildVCard(card(), "4.0"));
    expect(lines).toContain("NOTE:Extensão: 2214");
  });

  it("leaves out fields that privacy or placement exclude", () => {
    const vcard = buildVCard(card(false), "4.0");
    expect(vcard).not.toContain("555 0142");
    expect(vcard).not.toContain("Beira");
  });

  it("writes vCard 3.0 for older phones", () => {
    const lines = unfolded(buildVCard(card(), "3.0"));
    expect(lines[1]).toBe("VERSION:3.0");
    expect(lines).toContain("TEL;TYPE=CELL:+258 84 555 0142");
    expect(lines).not.toContain("KIND:individual");
  });

  it("embeds a JPEG photo in the form each version expects", () => {
    const photo = { jpegBase64: "/9j/4AAQSkZJRg==" };
    expect(unfolded(buildVCard({ ...card(), photo }, "4.0"))).toContain(
      "PHOTO:data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    );
    expect(unfolded(buildVCard({ ...card(), photo }, "3.0"))).toContain(
      "PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRg==",
    );
  });

  it("refuses a photo that is not base64", () => {
    expect(() =>
      buildVCard({ ...card(), photo: { jpegBase64: "x\r\nURL:evil" } }, "4.0"),
    ).toThrow();
  });

  it("cannot be broken by a value with line breaks", () => {
    const base = card();
    const hostile = {
      ...base,
      fields: base.fields.map((field) =>
        field.key === "jobTitle"
          ? { ...field, value: "Gestora\r\nTEL:+1 555 0100" }
          : field,
      ),
    };
    const lines = unfolded(buildVCard(hostile, "4.0"));
    expect(lines.filter((line) => line.startsWith("TEL"))).toHaveLength(1);
  });
});

describe("buildVCard hardening", () => {
  it("defaults to vCard 3.0, which Outlook imports reliably", () => {
    expect(DEFAULT_VCARD_VERSION).toBe("3.0");
  });

  it("applies the privacy flags itself, even if the caller forgot", () => {
    const vcard = buildVCard(card(false), "3.0");
    expect(vcard).not.toContain("555 0142");
  });

  it("cleans names taken outside the field list", () => {
    const lines = unfolded(
      buildVCard(
        { ...card(), names: { firstName: "Ana\u0000\u202E", lastName: "Machava\u001B" } },
        "3.0",
      ),
    );
    expect(lines).toContain("N:Machava;Ana;;;");
  });

  it("refuses a card with no name at all", () => {
    const base = card();
    const nameless = {
      ...base,
      names: { firstName: " ", lastName: "" },
      fields: base.fields.filter((field) => field.key !== "displayName"),
    };
    expect(() => buildVCard(nameless, "3.0")).toThrow();
  });

  it("leaves ORG out when there is no organisation", () => {
    const lines = unfolded(buildVCard({ ...card(), organisation: "" }, "3.0"));
    expect(lines.some((line) => line.startsWith("ORG"))).toBe(false);
  });

  it("accepts only an https card URL", () => {
    expect(() =>
      buildVCard({ ...card(), cardUrl: "https://x.example/c/a\r\nTEL:1" }, "3.0"),
    ).toThrow();
    expect(() =>
      buildVCard({ ...card(), cardUrl: "http://cards.cornelder.co.mz/c/a" }, "3.0"),
    ).toThrow();
  });

  it("accepts plain http only for a local development card URL", () => {
    const lines = unfolded(
      buildVCard({ ...card(), cardUrl: "http://localhost:3000/c/ana-machava" }, "3.0"),
    );
    expect(lines).toContain("SOURCE:http://localhost:3000/c/ana-machava");
    expect(() =>
      buildVCard({ ...card(), cardUrl: "http://localhost.evil.example/c/a" }, "3.0"),
    ).toThrow();
  });

  it("refuses an oversized or malformed photo", () => {
    expect(() =>
      buildVCard({ ...card(), photo: { jpegBase64: "A".repeat(200_004) } }, "3.0"),
    ).toThrow();
    expect(() =>
      buildVCard({ ...card(), photo: { jpegBase64: "AAAAA" } }, "3.0"),
    ).toThrow();
  });

  it("stamps REV from the card's last change", () => {
    const lines = unfolded(
      buildVCard({ ...card(), revision: new Date("2026-12-04T19:05:09.123Z") }, "3.0"),
    );
    expect(lines).toContain("REV:20261204T190509Z");
  });

  it("keeps PRODID in plain ASCII", () => {
    const prodid = unfolded(buildVCard(card(), "3.0")).find((line) =>
      line.startsWith("PRODID"),
    );
    expect(prodid).toMatch(/^[\x20-\x7E]+$/);
  });
});

describe("vcardFileName", () => {
  it("is a safe, readable .vcf name", () => {
    expect(vcardFileName("João Simões")).toBe("joao-simoes.vcf");
  });
});
