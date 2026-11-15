import { describe, expect, it } from "vitest";
import { MAX_ROSTER_DAYS, weekError } from "./schemas";
import { FRESH_HOURS, isFresh, rosterHighlights } from "./week";

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function roster(id: string, start: string, end: string, createdAt = day(start)) {
  return { id, weekStart: day(start), weekEnd: day(end), createdAt };
}

describe("rosterHighlights", () => {
  it("returns the roster covering today and the next one already published", () => {
    // Arrange: Friday 2026-11-13 — this week's table and next week's, sent today.
    const rosters = [
      roster("next", "2026-11-16", "2026-11-22"),
      roster("this", "2026-11-09", "2026-11-15"),
      roster("old", "2026-11-02", "2026-11-08"),
    ];

    // Act
    const result = rosterHighlights(rosters, day("2026-11-13"));

    // Assert
    expect(result.current?.id).toBe("this");
    expect(result.upcoming?.id).toBe("next");
  });

  it("prefers the most recently published table when two cover the same day", () => {
    const rosters = [
      roster("first", "2026-11-13", "2026-11-19", new Date("2026-11-13T08:00:00Z")),
      roster("fixed", "2026-11-13", "2026-11-19", new Date("2026-11-13T10:00:00Z")),
    ];

    expect(rosterHighlights(rosters, day("2026-11-14")).current?.id).toBe("fixed");
  });

  it("counts the first and last day of the week as covered", () => {
    const rosters = [roster("week", "2026-11-09", "2026-11-15")];

    expect(rosterHighlights(rosters, day("2026-11-09")).current?.id).toBe("week");
    expect(rosterHighlights(rosters, day("2026-11-15")).current?.id).toBe("week");
  });

  it("returns nothing when no table covers today or later", () => {
    const rosters = [roster("old", "2026-11-02", "2026-11-08")];

    expect(rosterHighlights(rosters, day("2026-11-13"))).toEqual({
      current: null,
      upcoming: null,
    });
  });

  it("picks the nearest upcoming table when several are published ahead", () => {
    const rosters = [
      roster("later", "2026-11-23", "2026-11-29"),
      roster("sooner", "2026-11-16", "2026-11-22"),
    ];

    expect(rosterHighlights(rosters, day("2026-11-13")).upcoming?.id).toBe("sooner");
  });
});

describe("isFresh", () => {
  it(`is true for ${FRESH_HOURS} hours after publishing, then false`, () => {
    const createdAt = new Date("2026-11-13T09:00:00Z");
    const justBefore = new Date(createdAt.getTime() + FRESH_HOURS * 3_600_000 - 1);
    const after = new Date(createdAt.getTime() + FRESH_HOURS * 3_600_000 + 1);

    expect(isFresh(createdAt, justBefore)).toBe(true);
    expect(isFresh(createdAt, after)).toBe(false);
  });
});

describe("weekError", () => {
  it("accepts a week and refuses missing, reversed or overlong ranges", () => {
    const start = day("2026-11-06");

    expect(weekError(start, day("2026-11-08"))).toBeNull();
    expect(weekError(null, day("2026-11-08"))).toBe("invalid_date");
    expect(weekError(start, day("2026-11-05"))).toBe("ends_before_start");
    expect(
      weekError(start, new Date(start.getTime() + (MAX_ROSTER_DAYS + 1) * 86_400_000)),
    ).toBe("too_long");
  });
});
