import { describe, expect, it } from "vitest";
import {
  type CellValue,
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  parseEmployeeSheet,
} from "./parse";

const HEADER = IMPORT_COLUMNS.map((column) => column.label);

function row(
  values: Partial<Record<(typeof IMPORT_COLUMNS)[number]["key"], CellValue>>,
): CellValue[] {
  return IMPORT_COLUMNS.map((column) => values[column.key] ?? null);
}

describe("parseEmployeeSheet", () => {
  it("reads rows by header name, trimming and normalising values", () => {
    const result = parseEmployeeSheet([
      HEADER,
      row({
        email: "  Ana.Silva@Cornelder.co.mz ",
        firstName: "Ana",
        lastName: "Silva",
        phoneExt: 1234,
        department: "Recursos Humanos",
        birthDate: new Date(Date.UTC(1990, 4, 17)),
        hireDate: "03/02/2015",
        roles: "Colaborador; Recursos Humanos",
      }),
    ]);

    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({
      line: 2,
      email: "ana.silva@cornelder.co.mz",
      firstName: "Ana",
      lastName: "Silva",
      phoneExt: "1234",
      department: "Recursos Humanos",
      jobTitle: null,
      roles: ["Colaborador", "Recursos Humanos"],
    });
    expect(result.rows[0]?.birthDate?.toISOString()).toBe("1990-05-17T00:00:00.000Z");
    expect(result.rows[0]?.hireDate?.toISOString()).toBe("2015-02-03T00:00:00.000Z");
  });

  it("accepts headers in another order, case and accents", () => {
    const result = parseEmployeeSheet([
      ["APELIDO", "nome proprio", "Email"],
      ["Machava", "Rui", "rui@cornelder.co.mz"],
    ]);
    expect(result.missingColumns).toEqual([]);
    expect(result.rows[0]).toMatchObject({ firstName: "Rui", lastName: "Machava" });
  });

  it("reports missing required columns", () => {
    const result = parseEmployeeSheet([
      ["E-mail", "Apelido"],
      ["a@b.co", "X"],
    ]);
    expect(result.missingColumns).toEqual(["firstName"]);
    expect(result.rows).toEqual([]);
  });

  it("flags invalid rows with their sheet line and skips blank rows", () => {
    const result = parseEmployeeSheet([
      HEADER,
      row({ email: "not-an-email", firstName: "A", lastName: "B" }),
      row({}),
      row({ email: "c@cornelder.co.mz", lastName: "D" }),
      row({
        email: "e@cornelder.co.mz",
        firstName: "E",
        lastName: "F",
        birthDate: "31/02/1990",
      }),
    ]);
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      { line: 2, field: "email", code: "email" },
      { line: 4, field: "firstName", code: "required" },
      { line: 5, field: "birthDate", code: "date" },
    ]);
  });

  it("rejects the same e-mail twice in one file", () => {
    const result = parseEmployeeSheet([
      HEADER,
      row({ email: "x@cornelder.co.mz", firstName: "X", lastName: "Y" }),
      row({ email: "X@cornelder.co.mz", firstName: "X", lastName: "Z" }),
    ]);
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toEqual([{ line: 3, field: "email", code: "duplicate" }]);
  });

  it("refuses files above the row limit", () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) =>
      row({
        email: `u${index}@cornelder.co.mz`,
        firstName: "U",
        lastName: String(index),
      }),
    );
    const result = parseEmployeeSheet([HEADER, ...rows]);
    expect(result.tooManyRows).toBe(true);
    expect(result.rows).toEqual([]);
  });
});
