import { describe, expect, it } from "vitest";
import { toDateInput } from "./format";

describe("toDateInput", () => {
  it("formats a date as YYYY-MM-DD", () => {
    expect(toDateInput(new Date("2026-11-16T00:00:00Z"))).toBe("2026-11-16");
  });

  it("returns an empty string when there is no date", () => {
    expect(toDateInput(null)).toBe("");
    expect(toDateInput(undefined)).toBe("");
  });
});
