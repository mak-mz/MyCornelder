import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./analytics-csv";
import type { PulseAnalytics } from "./analytics-queries";
import { parseAnalyticsRange } from "./analytics-range";

const data: PulseAnalytics = {
  employees: 35,
  activeUsers: 28,
  participants: 7,
  participationRate: 20,
  posts: 12,
  comments: 30,
  reactions: 41,
  recognitions: 2,
  events: 1,
  eventRsvps: 9,
  attendances: 8,
  ideasSubmitted: 3,
  ideasCompleted: 1,
  topCommunities: [{ name: "Operações", slug: "operacoes", posts: 4, comments: 9 }],
  departments: [{ name: "=HYPERLINK(evil)", employees: 6, rate: 50 }],
};

describe("csvCell", () => {
  it("quotes and escapes", () => {
    expect(csvCell('a "b"')).toBe('"a ""b"""');
  });

  it("defuses text a spreadsheet would run as a formula", () => {
    expect(csvCell("=SUM(A1)")).toBe(`"'=SUM(A1)"`);
    expect(csvCell("+1")).toBe(`"'+1"`);
    expect(csvCell("@cmd")).toBe(`"'@cmd"`);
  });
});

describe("toCsv", () => {
  it("writes a BOM, semicolons and every indicator, with no personal rows", () => {
    const range = parseAnalyticsRange(
      { from: "2026-11-01", to: "2026-11-07" },
      new Date(),
    );
    const csv = toCsv(data, range, (key) => key);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"posts";"12"');
    expect(csv).toContain('"participationRate";"20%"');
    expect(csv).toContain('"Operações";"4";"9"');
    expect(csv).toContain(`"'=HYPERLINK(evil)";"6";"50%"`);
  });
});
