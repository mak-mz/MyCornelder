import { describe, expect, it } from "vitest";
import { firstParam, firstParamText } from "./search-params";

describe("firstParam", () => {
  it("returns a single value unchanged", () => {
    expect(firstParam(" week ")).toBe(" week ");
  });

  it("returns the first of repeated values", () => {
    expect(firstParam(["a", "b"])).toBe("a");
  });

  it("returns undefined when the parameter is missing", () => {
    expect(firstParam(undefined)).toBeUndefined();
    expect(firstParam([])).toBeUndefined();
  });
});

describe("firstParamText", () => {
  it("trims the value", () => {
    expect(firstParamText("  Maputo ")).toBe("Maputo");
  });

  it("treats blank values as missing", () => {
    expect(firstParamText("   ")).toBeUndefined();
    expect(firstParamText([""])).toBeUndefined();
    expect(firstParamText(undefined)).toBeUndefined();
  });
});
