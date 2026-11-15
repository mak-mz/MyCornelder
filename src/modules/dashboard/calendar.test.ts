import { describe, expect, it } from "vitest";
import { eventDaysInMonth, monthGrid } from "./calendar";

describe("monthGrid", () => {
  it("starts weeks on Monday: November 2026 begins on a Sunday", () => {
    expect(monthGrid(2026, 10)).toEqual({ leadingBlanks: 6, days: 30 });
  });

  it("knows February's length in a leap year", () => {
    expect(monthGrid(2028, 1)).toEqual({ leadingBlanks: 1, days: 29 });
  });
});

describe("eventDaysInMonth", () => {
  it("marks every Maputo day an event spans, clipped to the month", () => {
    // Arrange: 30 Oct 22:00 Maputo → 2 Nov 10:00 Maputo (UTC+2).
    const events = [
      {
        startsAt: new Date("2026-10-30T20:00:00Z"),
        endsAt: new Date("2026-11-02T08:00:00Z"),
      },
      {
        startsAt: new Date("2026-11-15T07:00:00Z"),
        endsAt: new Date("2026-11-15T09:00:00Z"),
      },
    ];

    // Act
    const days = eventDaysInMonth(events, 2026, 10);

    // Assert
    expect(days).toEqual([1, 2, 15]);
  });

  it("uses Maputo's date for an event late in the UTC evening", () => {
    // 23:30 UTC on 14 Nov is already 15 Nov in Maputo.
    const events = [
      {
        startsAt: new Date("2026-11-14T23:30:00Z"),
        endsAt: new Date("2026-11-14T23:45:00Z"),
      },
    ];

    expect(eventDaysInMonth(events, 2026, 10)).toEqual([15]);
  });
});
