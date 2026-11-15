import { describe, expect, it } from "vitest";
import { celebrationYear, congratulationSchema, isValidOccasionYear } from "./rules";

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("celebrationYear", () => {
  it("returns this year when the date is within the week around today", () => {
    expect(celebrationYear(utc("1990-11-18"), utc("2026-11-15"))).toBe(2026);
    expect(celebrationYear(utc("1990-11-10"), utc("2026-11-15"))).toBe(2026);
  });

  it("crosses the turn of the year in both directions", () => {
    expect(celebrationYear(utc("1985-01-02"), utc("2026-12-30"))).toBe(2027);
    expect(celebrationYear(utc("1985-12-29"), utc("2027-01-03"))).toBe(2026);
  });

  it("returns null outside the window", () => {
    expect(celebrationYear(utc("1990-12-01"), utc("2026-11-15"))).toBeNull();
  });
});

describe("isValidOccasionYear", () => {
  it("needs at least one full year for a work anniversary", () => {
    expect(isValidOccasionYear("WORK_ANNIVERSARY", utc("2026-11-10"), 2026)).toBe(false);
    expect(isValidOccasionYear("WORK_ANNIVERSARY", utc("2020-11-10"), 2026)).toBe(true);
    expect(isValidOccasionYear("BIRTHDAY", utc("2026-11-10"), 2026)).toBe(true);
  });
});

describe("congratulationSchema", () => {
  it("trims the message and rejects empty or unknown occasions", () => {
    expect(
      congratulationSchema.parse({
        recipientId: "u1",
        occasion: "BIRTHDAY",
        message: " Olá ",
      }).message,
    ).toBe("Olá");
    expect(
      congratulationSchema.safeParse({
        recipientId: "u1",
        occasion: "BIRTHDAY",
        message: "  ",
      }).success,
    ).toBe(false);
    expect(
      congratulationSchema.safeParse({
        recipientId: "u1",
        occasion: "OTHER",
        message: "x",
      }).success,
    ).toBe(false);
  });
});
