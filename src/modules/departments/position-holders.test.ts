import { describe, expect, it } from "vitest";
import {
  parseChartNote,
  parsePositionHolders,
  positionsHeldBy,
} from "./position-holders";

describe("parsePositionHolders", () => {
  it("reads the saved holders", () => {
    expect(
      parsePositionHolders({ MANAGING_DIRECTOR: "u1", DEPUTY_DIRECTOR: null }),
    ).toEqual({ MANAGING_DIRECTOR: "u1", DEPUTY_DIRECTOR: null });
  });

  it("leaves a missing position unset", () => {
    expect(parsePositionHolders({ MANAGING_DIRECTOR: "u1" })).toEqual({
      MANAGING_DIRECTOR: "u1",
      DEPUTY_DIRECTOR: null,
    });
  });

  it("treats a missing or malformed setting as no holders", () => {
    const none = { MANAGING_DIRECTOR: null, DEPUTY_DIRECTOR: null };
    expect(parsePositionHolders(undefined)).toEqual(none);
    expect(parsePositionHolders("u1")).toEqual(none);
    expect(parsePositionHolders({ MANAGING_DIRECTOR: 42 })).toEqual(none);
  });
});

describe("parseChartNote", () => {
  it("reads the saved note, including an empty one", () => {
    expect(parseChartNote({ text: "Base: OS 19/2021." })).toBe("Base: OS 19/2021.");
    expect(parseChartNote({ text: "" })).toBe("");
  });

  it("returns null when nothing usable is saved", () => {
    expect(parseChartNote(undefined)).toBeNull();
    expect(parseChartNote({ text: 42 })).toBeNull();
    expect(parseChartNote({ text: "x".repeat(2001) })).toBeNull();
  });
});

describe("positionsHeldBy", () => {
  it("lists every position the person holds", () => {
    const holders = { MANAGING_DIRECTOR: "u1", DEPUTY_DIRECTOR: "u1" };
    expect(positionsHeldBy(holders, "u1")).toEqual([
      "MANAGING_DIRECTOR",
      "DEPUTY_DIRECTOR",
    ]);
  });

  it("returns nothing for someone without a position", () => {
    expect(
      positionsHeldBy({ MANAGING_DIRECTOR: "u1", DEPUTY_DIRECTOR: null }, "u2"),
    ).toEqual([]);
  });
});
