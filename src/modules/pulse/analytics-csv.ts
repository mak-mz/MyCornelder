import type { PulseAnalytics } from "./analytics-queries";
import type { AnalyticsRange } from "./analytics-range";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** Quotes a CSV cell and defuses spreadsheet formulas (=, +, -, @ at the start). */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function line(cells: (string | number)[]): string {
  return cells.map(csvCell).join(";");
}

const KPI_KEYS = [
  "employees",
  "activeUsers",
  "participants",
  "posts",
  "comments",
  "reactions",
  "recognitions",
  "events",
  "eventRsvps",
  "attendances",
  "ideasSubmitted",
  "ideasCompleted",
] as const satisfies readonly (keyof PulseAnalytics)[];

/**
 * Semicolon-separated (what Excel expects in Portuguese locales), with a BOM
 * so accents open correctly. Aggregates only: no row is about one person.
 */
export function toCsv(data: PulseAnalytics, range: AnalyticsRange, t: Translate): string {
  const rows: string[] = [
    line([t("period", { from: range.from, to: range.to, days: range.days })]),
    "",
    line([t("indicator"), t("value")]),
    ...KPI_KEYS.map((key) => line([t(key), data[key]])),
    line([t("participationRate"), `${data.participationRate}%`]),
    "",
    line([t("community"), t("posts"), t("comments")]),
    ...data.topCommunities.map((row) => line([row.name, row.posts, row.comments])),
    "",
    line([t("department"), t("employees"), t("participationRate")]),
    ...data.departments.map((row) => line([row.name, row.employees, `${row.rate}%`])),
  ];
  return `﻿${rows.join("\r\n")}\r\n`;
}
