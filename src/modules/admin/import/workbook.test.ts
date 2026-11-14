import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseEmployeeSheet } from "./parse";
import {
  EMPLOYEE_SHEET,
  InvalidWorkbookError,
  buildImportTemplate,
  exampleRows,
  readWorksheetTable,
} from "./workbook";

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

describe("import workbook", () => {
  it("builds a template whose header the parser recognises", async () => {
    const template = await buildImportTemplate({
      departments: ["Recursos Humanos"],
      locations: ["Porto da Beira"],
      roles: ["Colaborador"],
    });
    const table = await readWorksheetTable(toArrayBuffer(template));
    const result = parseEmployeeSheet(table);
    expect(result.missingColumns).toEqual([]);
    expect(result.rows).toEqual([]);
  });

  it("reads typed cells, links and dates from a filled sheet", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(EMPLOYEE_SHEET);
    sheet.addRow([
      "E-mail *",
      "Nome próprio *",
      "Apelido *",
      "Data de nascimento",
      "Extensão",
    ]);
    sheet.addRow([
      { text: "rui@cornelder.co.mz", hyperlink: "mailto:rui@cornelder.co.mz" },
      "Rui",
      { richText: [{ text: "Mach" }, { text: "ava" }] },
      new Date(Date.UTC(1988, 0, 9)),
      2201,
    ]);
    const bytes = await workbook.xlsx.writeBuffer();

    const result = parseEmployeeSheet(await readWorksheetTable(bytes as ArrayBuffer));
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({
      email: "rui@cornelder.co.mz",
      lastName: "Machava",
      phoneExt: "2201",
    });
    expect(result.rows[0]?.birthDate?.toISOString()).toBe("1988-01-09T00:00:00.000Z");
  });

  it("rejects files that are not workbooks", async () => {
    const bytes = new TextEncoder().encode("email,name\n").buffer as ArrayBuffer;
    await expect(readWorksheetTable(bytes)).rejects.toBeInstanceOf(InvalidWorkbookError);
  });

  it("ships an example file that imports without errors", async () => {
    const departments = [
      "Direcção",
      "Operações Portuárias",
      "Comercial",
      "Finanças",
      "Recursos Humanos",
      "TI",
    ];
    const locations = ["Porto da Beira", "Escritório de Maputo"];
    const example = await buildImportTemplate(
      { departments, locations, roles: ["Colaborador"] },
      exampleRows(departments, locations),
    );
    const result = parseEmployeeSheet(await readWorksheetTable(toArrayBuffer(example)));
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(6);
    expect(result.rows[1]).toMatchObject({
      managerEmail: "helena.mabunda@exemplo.co.mz",
      department: "Operações Portuárias",
    });
    expect(result.rows[0]?.hireDate?.toISOString()).toBe("2004-06-01T00:00:00.000Z");
  });
});
