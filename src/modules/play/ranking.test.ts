import { describe, expect, it } from "vitest";
import {
  maputoMonthKey,
  monthKeyRange,
  periodRange,
  previousMonthKey,
  rankRows,
  recentMonthKeys,
} from "./ranking";

// 15 November 2026, 12:00 in Maputo.
const NOW = new Date("2026-11-15T10:00:00Z");

describe("periodRange", () => {
  it("bounds the current month in Maputo time", () => {
    const range = periodRange("month", NOW);
    expect(range.from?.toISOString()).toBe("2026-10-31T22:00:00.000Z");
    expect(range.to?.toISOString()).toBe("2026-11-30T22:00:00.000Z");
  });

  it("bounds the previous month, across the year boundary too", () => {
    const range = periodRange("previous", new Date("2026-01-10T10:00:00Z"));
    expect(range.from?.toISOString()).toBe("2025-11-30T22:00:00.000Z");
    expect(range.to?.toISOString()).toBe("2025-12-31T22:00:00.000Z");
  });

  it("bounds the current year and leaves all-time open", () => {
    const year = periodRange("year", NOW);
    expect(year.from?.toISOString()).toBe("2025-12-31T22:00:00.000Z");
    expect(year.to?.toISOString()).toBe("2026-12-31T22:00:00.000Z");
    expect(periodRange("all", NOW)).toEqual({ from: null, to: null });
  });

  it("treats the first hours of a month in Maputo as that month", () => {
    // 1 Nov 00:30 in Maputo is still 31 Oct in UTC.
    expect(maputoMonthKey(new Date("2026-10-31T22:30:00Z"))).toBe("2026-11");
  });
});

describe("month keys", () => {
  it("names the previous month", () => {
    expect(previousMonthKey(NOW)).toBe("2026-10");
  });

  it("parses keys and rejects malformed ones", () => {
    expect(monthKeyRange("2026-10")?.from?.toISOString()).toBe(
      "2026-09-30T22:00:00.000Z",
    );
    expect(monthKeyRange("2026-13")).toBeNull();
    expect(monthKeyRange("bad")).toBeNull();
  });

  it("lists recent months oldest first", () => {
    expect(recentMonthKeys(NOW, 3)).toEqual(["2026-09", "2026-10", "2026-11"]);
  });
});

describe("rankRows", () => {
  it("ranks by XP with shared positions for ties", () => {
    const ranked = rankRows([
      { id: "c", xp: 100 },
      { id: "a", xp: 300 },
      { id: "b", xp: 100 },
      { id: "d", xp: 50 },
    ]);
    expect(ranked.map((row) => [row.id, row.position])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 2],
      ["d", 4],
    ]);
  });

  it("leaves out employees with no XP in the period (and net-negative ones)", () => {
    expect(
      rankRows([
        { id: "a", xp: 0 },
        { id: "b", xp: -10 },
      ]),
    ).toEqual([]);
  });
});
