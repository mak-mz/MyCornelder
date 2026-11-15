/**
 * Reads the weekly "Piquete Geral" PDF (an Excel sheet saved as PDF) into a
 * table. Works on positioned text, so it follows the sheet's layout rather
 * than fixed coordinates: columns are found from the header row, sections
 * from the full-width title rows, and the support and emergency numbers from
 * the rows below the last shift.
 */

export interface PdfTextItem {
  text: string;
  x: number;
  y: number;
}

/** A link annotation; `rect` is [x1, y1, x2, y2] in PDF points. */
export interface PdfLink {
  url: string;
  rect: number[];
}

export interface RosterTableRow {
  date: string;
  shift: string;
  name: string;
  phone: string | null;
  altPhone: string | null;
  email: string | null;
}

export interface RosterTableSection {
  title: string | null;
  rows: RosterTableRow[];
}

export interface RosterTableContact {
  group: string | null;
  label: string;
  phone: string | null;
  note: string | null;
  noteUrl: string | null;
  email: string | null;
}

export interface RosterTable {
  title: string;
  week: number | null;
  /** `YYYY-MM-DD`, from the heading ("06.11 - 08.11.2026"). */
  weekStart: string | null;
  weekEnd: string | null;
  sections: RosterTableSection[];
  contacts: RosterTableContact[];
}

const COLUMNS = ["date", "shift", "name", "phone", "alt", "email"] as const;
type Column = (typeof COLUMNS)[number];
type Cells = Record<Column, PdfTextItem[]>;

/** Items on the same line differ by a point or two. */
const ROW_TOLERANCE = 3;
/** Values sit slightly left of their centred header. */
const COLUMN_SLACK = 25;
/** A merged group cell ("EMERGÊNCIAS") lies between the rows it spans. */
const MERGED_REACH = 15;
const SHIFT = /\d{1,2}h/i;
const EMPTY = new Set(["", "0", "N/A", "-"]);

interface Line {
  y: number;
  items: PdfTextItem[];
}

function toLines(items: readonly PdfTextItem[]): Line[] {
  const sorted = items
    .filter((item) => item.text.trim())
    .toSorted((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const item of sorted) {
    const line = lines.find(
      (candidate) => Math.abs(candidate.y - item.y) <= ROW_TOLERANCE,
    );
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  return lines.map((line) => ({
    ...line,
    items: line.items.toSorted((a, b) => a.x - b.x),
  }));
}

function findItem(line: Line, pattern: RegExp): PdfTextItem | undefined {
  return line.items.find((item) => pattern.test(item.text.trim()));
}

/** Left edge of each column, taken from the header and the data itself. */
function columnAnchors(
  header: Line,
  below: readonly Line[],
): Record<Column, number> | null {
  const date = findItem(header, /^DATA$/i);
  const shift = findItem(header, /^TURNO$/i);
  const name = findItem(header, /^Elemento/i);
  const phone = findItem(header, /^Contacto$/i);
  const alt = findItem(header, /^Contacto Alt/i);
  const email = findItem(header, /^E-?mail$/i);
  if (!date || !shift || !name || !phone || !alt || !email) return null;
  // The e-mail column is wide and its header centred: start it at the first address.
  const firstAddress = Math.min(
    ...below.flatMap((line) =>
      line.items.filter((i) => i.text.includes("@")).map((i) => i.x),
    ),
  );
  return {
    date: date.x,
    shift: shift.x,
    name: name.x,
    phone: phone.x,
    alt: alt.x,
    email: Math.min(email.x, firstAddress),
  };
}

function toCells(line: Line, anchors: Record<Column, number>): Cells {
  const cells: Cells = { date: [], shift: [], name: [], phone: [], alt: [], email: [] };
  for (const item of line.items) {
    const column =
      COLUMNS.findLast((candidate) => anchors[candidate] - COLUMN_SLACK <= item.x) ??
      "date";
    cells[column].push(item);
  }
  return cells;
}

function text(items: readonly PdfTextItem[]): string {
  return items
    .map((item) => item.text.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function value(items: readonly PdfTextItem[]): string | null {
  const joined = text(items);
  return EMPTY.has(joined.toUpperCase()) ? null : joined;
}

function linkAt(item: PdfTextItem | undefined, links: readonly PdfLink[]): string | null {
  if (!item) return null;
  const link = links.find(
    ({ rect: [x1 = 0, y1 = 0, x2 = 0, y2 = 0] }) =>
      item.x >= x1 - 2 && item.x <= x2 && item.y >= y1 - 2 && item.y <= y2 + 2,
  );
  return link?.url ?? null;
}

const pad = (part: string) => part.padStart(2, "0");

/** "Piquete Geral | 06.11 - 08.11.2026 SEMANA 45" → title, week and dates. */
function readHeading(
  heading: string,
): Pick<RosterTable, "title" | "week" | "weekStart" | "weekEnd"> {
  const dates =
    /(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s*-\s*(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(
      heading,
    );
  const week = /SEMANA\s*(\d{1,2})/i.exec(heading);
  const title = heading.split("|")[0]?.trim() || heading;
  if (!dates)
    return { title, week: week ? Number(week[1]) : null, weekStart: null, weekEnd: null };
  const [
    ,
    startDay = "",
    startMonth = "",
    startYear,
    endDay = "",
    endMonth = "",
    endYear = "",
  ] = dates;
  // "29.12 - 04.01.2027": the start is in the previous year.
  const year =
    startYear ??
    String(Number(endYear) - (Number(startMonth) > Number(endMonth) ? 1 : 0));
  return {
    title,
    week: week ? Number(week[1]) : null,
    weekStart: `${year}-${pad(startMonth)}-${pad(startDay)}`,
    weekEnd: `${endYear}-${pad(endMonth)}-${pad(endDay)}`,
  };
}

function readSections(
  lines: readonly Line[],
  anchors: Record<Column, number>,
): RosterTableSection[] {
  const sections: RosterTableSection[] = [{ title: null, rows: [] }];
  for (const line of lines) {
    const cells = toCells(line, anchors);
    // A full-width title cell can sit over any column, so judge it by its text.
    const only = line.items.length === 1 ? text(line.items) : "";
    const isTitle =
      only !== "" && !SHIFT.test(only) && !only.includes("@") && !/\d{3}/.test(only);
    if (isTitle) {
      sections.push({ title: text(line.items), rows: [] });
      continue;
    }
    sections.at(-1)?.rows.push({
      date: text(cells.date),
      shift: text(cells.shift),
      name: text(cells.name),
      phone: value(cells.phone),
      altPhone: value(cells.alt),
      email: value(cells.email),
    });
  }
  return sections.filter((section) => section.rows.length > 0);
}

function readContacts(
  lines: readonly Line[],
  anchors: Record<Column, number>,
  links: readonly PdfLink[],
): RosterTableContact[] {
  const labels: { y: number; text: string }[] = [];
  const contacts: (RosterTableContact & { y: number })[] = [];
  for (const line of lines) {
    const cells = toCells(line, anchors);
    const label = text([...cells.shift, ...cells.name]);
    if (!label) {
      if (cells.date.length) labels.push({ y: line.y, text: text(cells.date) });
      continue;
    }
    contacts.push({
      y: line.y,
      group: text(cells.date) || null,
      label,
      phone: value(cells.phone),
      note: value(cells.alt),
      noteUrl: linkAt(cells.alt[0], links),
      email: value(cells.email),
    });
  }
  return contacts.map(({ y, ...contact }) => {
    if (contact.group) return contact;
    const merged = labels
      .filter((candidate) => Math.abs(candidate.y - y) <= MERGED_REACH)
      .toSorted((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
    return { ...contact, group: merged?.text ?? null };
  });
}

/** The roster table in a page of positioned text, or null if it is not one. */
export function parseRosterTable(
  items: readonly PdfTextItem[],
  links: readonly PdfLink[],
): RosterTable | null {
  const lines = toLines(items);
  const headerIndex = lines.findIndex(
    (line) => findItem(line, /^TURNO$/i) && findItem(line, /^Contacto$/i),
  );
  const header = lines[headerIndex];
  if (!header) return null;
  const below = lines.slice(headerIndex + 1);
  const anchors = columnAnchors(header, below);
  if (!anchors) return null;

  const lastShift = below.findLastIndex((line) =>
    SHIFT.test(text(toCells(line, anchors).shift)),
  );
  const heading = text(lines.slice(0, headerIndex).flatMap((line) => line.items));
  return {
    ...readHeading(heading),
    sections: readSections(below.slice(0, lastShift + 1), anchors),
    contacts: readContacts(below.slice(lastShift + 1), anchors, links),
  };
}
