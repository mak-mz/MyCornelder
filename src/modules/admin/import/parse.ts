import { z } from "zod";

/** Cell values as read from a worksheet (see workbook.ts). */
export type CellValue = string | number | boolean | Date | null | undefined;

/** Largest number of employees accepted in one file. */
export const MAX_IMPORT_ROWS = 2000;

const DAY_MS = 86_400_000;
/** Excel's day zero for serial dates (1900 system, leap-year bug included). */
const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MAX_EXCEL_SERIAL = 80_000;

/**
 * Template columns, in order. `label` is the Portuguese header written to the
 * template; `aliases` are other headers accepted when reading a file.
 */
export const IMPORT_COLUMNS = [
  {
    key: "email",
    label: "E-mail *",
    required: true,
    aliases: ["email", "correio electronico"],
  },
  {
    key: "firstName",
    label: "Nome próprio *",
    required: true,
    aliases: ["first name", "nome"],
  },
  {
    key: "lastName",
    label: "Apelido *",
    required: true,
    aliases: ["last name", "surname"],
  },
  {
    key: "employeeNo",
    label: "N.º de colaborador",
    required: false,
    aliases: ["numero de colaborador", "n colaborador", "employee no", "employee number"],
  },
  { key: "jobTitle", label: "Cargo", required: false, aliases: ["funcao", "job title"] },
  { key: "department", label: "Departamento", required: false, aliases: ["department"] },
  {
    key: "location",
    label: "Localização",
    required: false,
    aliases: ["local", "location"],
  },
  {
    key: "managerEmail",
    label: "E-mail do responsável",
    required: false,
    aliases: ["responsavel", "responsavel directo", "manager", "manager email"],
  },
  { key: "phoneExt", label: "Extensão", required: false, aliases: ["extension", "ext"] },
  {
    key: "mobilePhone",
    label: "Telemóvel",
    required: false,
    aliases: ["mobile", "telefone movel"],
  },
  {
    key: "birthDate",
    label: "Data de nascimento",
    required: false,
    aliases: ["birth date", "date of birth", "nascimento"],
  },
  {
    key: "hireDate",
    label: "Data de entrada",
    required: false,
    aliases: ["data de admissao", "hire date", "start date"],
  },
  {
    key: "roles",
    label: "Perfis de acesso",
    required: false,
    aliases: ["perfis", "funcoes", "roles"],
  },
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMNS)[number]["key"];

export interface ImportRow {
  /** Row number in the worksheet, for error messages. */
  line: number;
  email: string;
  firstName: string;
  lastName: string;
  employeeNo: string | null;
  jobTitle: string | null;
  department: string | null;
  location: string | null;
  managerEmail: string | null;
  phoneExt: string | null;
  mobilePhone: string | null;
  birthDate: Date | null;
  hireDate: Date | null;
  /** Role names or keys as written in the file; resolved later. */
  roles: string[];
}

export type RowErrorCode = "required" | "email" | "date" | "duplicate" | "too_long";

export interface RowError {
  line: number;
  field: ImportColumnKey;
  code: RowErrorCode;
}

export interface ParseResult {
  rows: ImportRow[];
  errors: RowError[];
  missingColumns: ImportColumnKey[];
  tooManyRows: boolean;
}

/** Lower-case, accent-free, punctuation-free form used to compare text. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const HEADER_LOOKUP: ReadonlyMap<string, ImportColumnKey> = new Map(
  IMPORT_COLUMNS.flatMap((column) =>
    [column.label, column.key, ...column.aliases].map(
      (name) => [normalizeText(name), column.key] as const,
    ),
  ),
);

const emailSchema = z.string().email().max(254);
const TEXT_LIMITS: Partial<Record<ImportColumnKey, number>> = {
  firstName: 80,
  lastName: 80,
  employeeNo: 30,
  jobTitle: 120,
  department: 120,
  location: 120,
  phoneExt: 10,
  mobilePhone: 30,
};

function toText(value: CellValue): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  return text === "" ? null : text;
}

function utcDate(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const valid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return valid ? date : null;
}

/** Returns undefined when the cell is empty and null when it is not a date. */
export function toDate(value: CellValue): Date | null | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return utcDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === "number") {
    if (value < 1 || value > MAX_EXCEL_SERIAL) return null;
    return toDate(new Date(EXCEL_EPOCH_MS + Math.floor(value) * DAY_MS));
  }
  const text = String(value).trim();
  if (text === "") return undefined;
  const dayFirst = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (dayFirst)
    return utcDate(Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1]));
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (iso) return utcDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  return null;
}

function isBlankRow(cells: readonly CellValue[]): boolean {
  return cells.every((cell) => toText(cell) === null);
}

function mapHeader(cells: readonly CellValue[]): Map<ImportColumnKey, number> {
  const columns = new Map<ImportColumnKey, number>();
  cells.forEach((cell, index) => {
    const text = toText(cell);
    const key = text ? HEADER_LOOKUP.get(normalizeText(text)) : undefined;
    if (key && !columns.has(key)) columns.set(key, index);
  });
  return columns;
}

function parseRow(
  cells: readonly CellValue[],
  line: number,
  columns: Map<ImportColumnKey, number>,
): { row: ImportRow | null; errors: RowError[] } {
  const errors: RowError[] = [];
  const cell = (key: ImportColumnKey): CellValue => {
    const index = columns.get(key);
    return index === undefined ? null : cells[index];
  };
  const text = (key: ImportColumnKey): string | null => {
    const value = toText(cell(key));
    const limit = TEXT_LIMITS[key];
    if (value && limit && value.length > limit) {
      errors.push({ line, field: key, code: "too_long" });
    }
    return value;
  };
  const date = (key: "birthDate" | "hireDate"): Date | null => {
    const value = toDate(cell(key));
    if (value === null) errors.push({ line, field: key, code: "date" });
    return value ?? null;
  };

  const email = toText(cell("email"))?.toLowerCase() ?? null;
  if (!email) errors.push({ line, field: "email", code: "required" });
  else if (!emailSchema.safeParse(email).success) {
    errors.push({ line, field: "email", code: "email" });
  }
  const firstName = text("firstName");
  if (!firstName) errors.push({ line, field: "firstName", code: "required" });
  const lastName = text("lastName");
  if (!lastName) errors.push({ line, field: "lastName", code: "required" });

  const row: ImportRow = {
    line,
    email: email ?? "",
    firstName: firstName ?? "",
    lastName: lastName ?? "",
    employeeNo: text("employeeNo"),
    jobTitle: text("jobTitle"),
    department: text("department"),
    location: text("location"),
    managerEmail: toText(cell("managerEmail"))?.toLowerCase() ?? null,
    phoneExt: text("phoneExt"),
    mobilePhone: text("mobilePhone"),
    birthDate: date("birthDate"),
    hireDate: date("hireDate"),
    roles: (toText(cell("roles")) ?? "")
      .split(/[,;]/)
      .map((role) => role.trim())
      .filter(Boolean),
  };
  return { row: errors.length === 0 ? row : null, errors };
}

/**
 * Reads an employee table: the first non-empty row is the header, every other
 * non-empty row is an employee. Pure, so it is unit-tested without Excel.
 */
export function parseEmployeeSheet(
  table: readonly (readonly CellValue[])[],
): ParseResult {
  const headerIndex = table.findIndex((cells) => !isBlankRow(cells));
  const empty: ParseResult = {
    rows: [],
    errors: [],
    missingColumns: [],
    tooManyRows: false,
  };
  if (headerIndex === -1) {
    return { ...empty, missingColumns: ["email", "firstName", "lastName"] };
  }

  const columns = mapHeader(table[headerIndex] ?? []);
  const missingColumns = IMPORT_COLUMNS.filter(
    (column) => column.required && !columns.has(column.key),
  ).map((column) => column.key);
  if (missingColumns.length > 0) return { ...empty, missingColumns };

  const dataRows = table
    .map((cells, index) => ({ cells, line: index + 1 }))
    .slice(headerIndex + 1)
    .filter(({ cells }) => !isBlankRow(cells));
  if (dataRows.length > MAX_IMPORT_ROWS) return { ...empty, tooManyRows: true };

  const seen = new Set<string>();
  const rows: ImportRow[] = [];
  const errors: RowError[] = [];
  for (const { cells, line } of dataRows) {
    const parsed = parseRow(cells, line, columns);
    errors.push(...parsed.errors);
    if (!parsed.row) continue;
    if (seen.has(parsed.row.email)) {
      errors.push({ line, field: "email", code: "duplicate" });
      continue;
    }
    seen.add(parsed.row.email);
    rows.push(parsed.row);
  }
  return { rows, errors, missingColumns: [], tooManyRows: false };
}
