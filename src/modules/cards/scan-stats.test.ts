import { describe, expect, it } from "vitest";
import { groupScanCounts, scanPeriods, summariseSources } from "./scan-stats";

describe("summariseSources", () => {
  it("counts every source, zero for the ones never used", () => {
    expect(
      summariseSources([
        { source: "QR", count: 5 },
        { source: "LINK", count: 2 },
      ]),
    ).toEqual({ bySource: { QR: 5, NFC: 0, LINK: 2, WALLET: 0 }, total: 7 });
  });

  it("is all zero with no scans", () => {
    expect(summariseSources([]).total).toBe(0);
  });
});

describe("scanPeriods", () => {
  it("covers the last 30 days and the last 12 months", () => {
    const periods = scanPeriods(new Date("2026-12-05T10:00:00Z"));
    expect(periods.recentSince.toISOString()).toBe("2026-11-05T10:00:00.000Z");
    expect(periods.yearSince.toISOString()).toBe("2025-12-05T10:00:00.000Z");
  });
});

describe("groupScanCounts", () => {
  const cards = [
    { id: "c1", group: { key: "t1", name: "Cornelder" } },
    { id: "c2", group: { key: "t1", name: "Cornelder" } },
    { id: "c3", group: { key: "t2", name: "Terminal" } },
    { id: "c4", group: null },
  ];

  it("adds up the cards of each group, busiest first", () => {
    const groups = groupScanCounts(
      cards,
      new Map([
        ["c1", 1],
        ["c3", 4],
      ]),
      new Map([
        ["c1", 3],
        ["c2", 2],
        ["c3", 4],
        ["c4", 1],
      ]),
    );
    expect(groups).toEqual([
      { key: "t1", name: "Cornelder", cards: 2, recent: 1, year: 5 },
      { key: "t2", name: "Terminal", cards: 1, recent: 4, year: 4 },
      { key: null, name: null, cards: 1, recent: 0, year: 1 },
    ]);
  });

  it("orders groups with as many scans by name, the cards with none last", () => {
    const year = new Map([
      ["c1", 2],
      ["c3", 2],
      ["c4", 2],
    ]);
    const tied = [cards[3], cards[2], cards[0]];
    expect(groupScanCounts(tied, new Map(), year).map((group) => group.name)).toEqual([
      "Cornelder",
      "Terminal",
      null,
    ]);
  });

  it("leaves out cards with no scans in the year", () => {
    expect(groupScanCounts(cards, new Map(), new Map([["c3", 2]]))).toEqual([
      { key: "t2", name: "Terminal", cards: 1, recent: 0, year: 2 },
    ]);
  });
});
