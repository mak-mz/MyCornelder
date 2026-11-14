import ExcelJS from "exceljs";
import { type CellValue, IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "./parse";

export const EMPLOYEE_SHEET = "Colaboradores";
const LISTS_SHEET = "Listas";
const HELP_SHEET = "Instruções";
const BRAND_BLUE = "FF2E2E6F";
const WHITE = "FFFFFFFF";
const COLUMN_WIDTH = 22;
const DATE_FORMAT = "dd/mm/yyyy";

export class InvalidWorkbookError extends Error {
  constructor() {
    super("The file is not a readable .xlsx workbook");
    this.name = "InvalidWorkbookError";
  }
}

type RawValue = ExcelJS.CellValue;

/** Flattens ExcelJS cell objects (rich text, links, formulas) to plain values. */
function plainValue(value: RawValue): CellValue {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("text" in value && typeof value.text === "string") return value.text;
  if ("result" in value) return plainValue(value.result as RawValue);
  return null;
}

/** Reads the employee sheet (or the first sheet) as a table of plain values. */
export async function readWorksheetTable(bytes: ArrayBuffer): Promise<CellValue[][]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes);
  } catch {
    throw new InvalidWorkbookError();
  }
  const sheet = workbook.getWorksheet(EMPLOYEE_SHEET) ?? workbook.worksheets[0];
  if (!sheet) throw new InvalidWorkbookError();

  // Header plus the row limit plus one, so the parser can report "too many".
  const lastRow = Math.min(sheet.rowCount, MAX_IMPORT_ROWS + 2);
  const width = sheet.columnCount;
  const table: CellValue[][] = [];
  for (let r = 1; r <= lastRow; r += 1) {
    const row = sheet.getRow(r);
    const cells: CellValue[] = [];
    for (let c = 1; c <= width; c += 1) cells.push(plainValue(row.getCell(c).value));
    table.push(cells);
  }
  return table;
}

export interface TemplateLists {
  departments: readonly string[];
  locations: readonly string[];
  roles: readonly string[];
}

function columnLetter(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

function addListColumn(
  sheet: ExcelJS.Worksheet,
  column: number,
  title: string,
  values: readonly string[],
) {
  sheet.getCell(1, column).value = title;
  sheet.getCell(1, column).font = { bold: true };
  values.forEach((value, index) => {
    sheet.getCell(index + 2, column).value = value;
  });
  sheet.getColumn(column).width = 32;
}

function addDropdown(
  sheet: ExcelJS.Worksheet,
  key: string,
  listColumn: number,
  count: number,
): void {
  const index = IMPORT_COLUMNS.findIndex((column) => column.key === key);
  if (index === -1 || count === 0) return;
  const letter = columnLetter(listColumn - 1);
  const formula = `${LISTS_SHEET}!$${letter}$2:$${letter}$${count + 1}`;
  for (let r = 2; r <= MAX_IMPORT_ROWS + 1; r += 1) {
    sheet.getCell(r, index + 1).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [formula],
    };
  }
}

const HELP_LINES = [
  "Como preencher",
  "Uma linha por colaborador. As colunas com * são obrigatórias.",
  "O e-mail identifica a pessoa: se já existir, a conta é actualizada; se não, é criada.",
  "Nas contas novas é gerada uma palavra-passe temporária, mostrada no fim da importação.",
  "Células vazias numa conta existente mantêm o valor actual.",
  "Departamento e Localização têm de existir no MyCornelder (ver folha Listas).",
  "E-mail do responsável: e-mail de outro colaborador, já existente ou neste ficheiro.",
  "Datas no formato dd/mm/aaaa.",
  "Perfis de acesso: separados por vírgula. Vazio = Colaborador. Só se aplicam a contas novas.",
  `Máximo de ${MAX_IMPORT_ROWS} colaboradores por ficheiro.`,
];

/** Builds the import template with dropdown lists of valid values. */
/** Rows in IMPORT_COLUMNS order, used for the example workbook. */
export type ExampleRow = readonly CellValue[];

const date = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));

/**
 * Fictional people (domain exemplo.co.mz) showing every column filled in the
 * expected format: managers referenced by e-mail, dd/mm/aaaa dates, roles.
 */
export function exampleRows(
  departments: readonly string[],
  locations: readonly string[],
): ExampleRow[] {
  const dept = (index: number) =>
    departments[index % Math.max(departments.length, 1)] ?? "";
  const place = (index: number) => locations[index % Math.max(locations.length, 1)] ?? "";
  return [
    [
      "helena.mabunda@exemplo.co.mz",
      "Helena",
      "Mabunda",
      "CDM-0101",
      "Directora de Operações",
      dept(1),
      place(0),
      "",
      "2100",
      "+258 84 100 0101",
      date(1979, 3, 14),
      date(2004, 6, 1),
      "Gestor de Departamento",
    ],
    [
      "jorge.sitoe@exemplo.co.mz",
      "Jorge",
      "Sitoe",
      "CDM-0102",
      "Supervisor de Terminal",
      dept(1),
      place(0),
      "helena.mabunda@exemplo.co.mz",
      "2105",
      "+258 84 100 0102",
      date(1986, 11, 2),
      date(2011, 2, 15),
      "",
    ],
    [
      "amina.cossa@exemplo.co.mz",
      "Amina",
      "Cossa",
      "CDM-0103",
      "Operadora de Grua",
      dept(1),
      place(0),
      "jorge.sitoe@exemplo.co.mz",
      "",
      "+258 84 100 0103",
      date(1993, 7, 21),
      date(2018, 9, 3),
      "",
    ],
    [
      "paulo.nhantumbo@exemplo.co.mz",
      "Paulo",
      "Nhantumbo",
      "CDM-0201",
      "Técnico de Recursos Humanos",
      dept(4),
      place(0),
      "",
      "2200",
      "+258 84 100 0201",
      date(1990, 1, 9),
      date(2015, 4, 20),
      "Recursos Humanos",
    ],
    [
      "sara.langa@exemplo.co.mz",
      "Sara",
      "Langa",
      "CDM-0301",
      "Analista Financeira",
      dept(3),
      place(1),
      "",
      "3100",
      "",
      date(1995, 12, 5),
      date(2020, 1, 13),
      "",
    ],
    [
      "tomas.macuacua@exemplo.co.mz",
      "Tomás",
      "Macuácua",
      "CDM-0401",
      "Técnico de Sistemas",
      dept(5),
      place(1),
      "",
      "3200",
      "+258 84 100 0401",
      date(1991, 5, 30),
      date(2016, 8, 8),
      "",
    ],
  ];
}

export async function buildImportTemplate(
  lists: TemplateLists,
  rows: readonly ExampleRow[] = [],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "MyCornelder";

  const sheet = workbook.addWorksheet(EMPLOYEE_SHEET, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = IMPORT_COLUMNS.map((column) => ({
    header: column.label,
    key: column.key,
    width: COLUMN_WIDTH,
    style: column.key.endsWith("Date") ? { numFmt: DATE_FORMAT } : undefined,
  }));
  rows.forEach((row) => sheet.addRow([...row]));
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: WHITE } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_BLUE } };
  header.height = 22;

  const lookups = workbook.addWorksheet(LISTS_SHEET);
  addListColumn(lookups, 1, "Departamentos", lists.departments);
  addListColumn(lookups, 2, "Localizações", lists.locations);
  addListColumn(lookups, 3, "Perfis de acesso", lists.roles);
  addDropdown(sheet, "department", 1, lists.departments.length);
  addDropdown(sheet, "location", 2, lists.locations.length);

  const help = workbook.addWorksheet(HELP_SHEET);
  help.getColumn(1).width = 110;
  HELP_LINES.forEach((line, index) => {
    help.getCell(index + 1, 1).value = line;
  });
  help.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND_BLUE } };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
