import { describe, expect, it } from "vitest";
import {
  MAX_RANGE_DAYS,
  maputoDay,
  maputoDayStart,
  parseAnalyticsRange,
  percentage,
} from "./analytics-range";

// 16 Nov 2026, 23:30 in Maputo (21:30 UTC).
const now = new Date(Date.UTC(2026, 10, 16, 21, 30));

describe("maputoDayStart / maputoDay", () => {
  it("starts a Maputo day at 22:00 UTC the evening before", () => {
    expect(maputoDayStart("2026-11-16")?.toISOString()).toBe("2026-11-15T22:00:00.000Z");
  });

  it("rejects malformed and impossible dates", () => {
    expect(maputoDayStart("2026-02-30")).toBeNull();
    expect(maputoDayStart("16/11/2026")).toBeNull();
  });

  it("reads the Maputo calendar day of an instant", () => {
    // 22:30 UTC is already the next day in Maputo.
    expect(maputoDay(new Date(Date.UTC(2026, 10, 16, 22, 30)))).toBe("2026-11-17");
  });
});

describe("parseAnalyticsRange", () => {
  it("defaults to the last 30 days up to today, today included", () => {
    const range = parseAnalyticsRange({}, now);
    expect(range).toMatchObject({ from: "2026-10-18", to: "2026-11-16", days: 30 });
    expect(range.end.toISOString()).toBe("2026-11-16T22:00:00.000Z");
  });

  it("uses the given days, inclusive", () => {
    expect(
      parseAnalyticsRange({ from: "2026-11-01", to: "2026-11-07" }, now),
    ).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-07",
      days: 7,
    });
  });

  it("swaps reversed dates and ignores invalid ones", () => {
    expect(
      parseAnalyticsRange({ from: "2026-11-07", to: "2026-11-01" }, now),
    ).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-07",
    });
    expect(parseAnalyticsRange({ from: "nonsense", to: "2026-11-10" }, now).to).toBe(
      "2026-11-10",
    );
  });

  it("limits the span to a year", () => {
    const range = parseAnalyticsRange({ from: "2020-01-01", to: "2026-11-16" }, now);
    expect(range.days).toBe(MAX_RANGE_DAYS);
    expect(range.to).toBe("2026-11-16");
  });
});

describe("percentage", () => {
  it("rounds to a whole percent and never divides by zero", () => {
    expect(percentage(1, 3)).toBe(33);
    expect(percentage(5, 0)).toBe(0);
  });
});
