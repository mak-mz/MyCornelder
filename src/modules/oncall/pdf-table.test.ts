import { describe, expect, it } from "vitest";
import sample from "./fixtures/piquete-sample.json";
import { parseRosterTable } from "./pdf-table";

/** The emailed "Piquete Geral" PDF, with every name, number and e-mail replaced. */
const table = parseRosterTable(sample.items, sample.links);

describe("parseRosterTable", () => {
  it("reads the title, week number and dates from the heading", () => {
    expect(table).toMatchObject({
      title: "Piquete Geral",
      week: 45,
      weekStart: "2026-11-06",
      weekEnd: "2026-11-08",
    });
  });

  it("splits the rows into the PDF's sections, in order", () => {
    expect(table?.sections.map((section) => section.title)).toEqual([
      null,
      "SOA | TÉCNICOS de ASSO",
      "SEGA | OFICIAIS DE SEGURANÇA",
      "MANUTENÇÃO & ELECTRICISTAS PLANTÃO/ STANDBY",
    ]);
    expect(table?.sections.map((section) => section.rows.length)).toEqual([1, 5, 5, 7]);
  });

  it("keeps each column of a row, with 0 and N/A read as empty", () => {
    const [first] = table?.sections[1]?.rows ?? [];
    expect(first).toEqual({
      date: "06 nov sex",
      shift: "19h/07h",
      name: expect.stringMatching(/^Pessoa \d+$/),
      phone: expect.stringMatching(/^84 000 \d{4}$/),
      altPhone: null,
      email: expect.stringMatching(/@example\.com$/),
    });
  });

  it("joins a date written across several pieces", () => {
    const maintenance = table?.sections[3]?.rows ?? [];
    expect(maintenance[0]?.date).toBe("06 - 08 nov sex - dom");
  });

  it("reads the support and emergency numbers under the table, with their group", () => {
    expect(table?.contacts.map(({ group, label }) => [group, label])).toEqual([
      ["APOIO", "Linha Verde de Denúncias"],
      ["SECTOR DE SEGURO", "PLANTÃO/ STANDBY"],
      ["ICT", "PLANTÃO/ STANDBY"],
      ["EMERGÊNCIAS", "Bombeiros"],
      ["EMERGÊNCIAS", "Ambulância (1o Socorros)"],
    ]);
    expect(table?.contacts[0]).toMatchObject({
      note: "FORMULÁRIO",
      noteUrl: "https://example.com/form",
    });
    expect(table?.contacts[3]).toMatchObject({ note: "Rádio Canal 1 e 8", email: null });
  });

  it("returns null for a PDF without the table's header row", () => {
    expect(parseRosterTable([{ text: "Relatório", x: 10, y: 500 }], [])).toBeNull();
  });
});
