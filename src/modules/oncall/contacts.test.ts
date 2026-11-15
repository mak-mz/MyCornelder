import { describe, expect, it } from "vitest";
import { MAX_CONTACTS, contactsToText, parseContacts, telHref } from "./contacts";

describe("parseContacts", () => {
  it("reads one 'name | number' pair per line and skips blank lines", () => {
    // Arrange
    const text = "Bombeiros | 198\n\n  Segurança do Porto |  +258 84 000 0000 \n";

    // Act
    const result = parseContacts(text);

    // Assert
    expect(result).toEqual({
      ok: true,
      contacts: [
        { label: "Bombeiros", phone: "198" },
        { label: "Segurança do Porto", phone: "+258 84 000 0000" },
      ],
    });
  });

  it("reports the first line that has no separator or an invalid number", () => {
    expect(parseContacts("Bombeiros | 198\nPolícia 119")).toEqual({
      ok: false,
      line: 2,
    });
    expect(parseContacts("Clínica | ligar já")).toEqual({ ok: false, line: 1 });
  });

  it(`refuses more than ${MAX_CONTACTS} contacts`, () => {
    const text = Array.from(
      { length: MAX_CONTACTS + 1 },
      (_, i) => `C${i} | 19${i}`,
    ).join("\n");

    expect(parseContacts(text)).toEqual({ ok: false, line: MAX_CONTACTS + 1 });
  });

  it("round-trips through contactsToText", () => {
    const contacts = [{ label: "Bombeiros", phone: "198" }];

    expect(parseContacts(contactsToText(contacts))).toEqual({ ok: true, contacts });
  });
});

describe("telHref", () => {
  it("keeps only digits and a leading plus", () => {
    expect(telHref("+258 (84) 000-0000")).toBe("tel:+258840000000");
  });
});
