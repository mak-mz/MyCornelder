import { describe, expect, it } from "vitest";
import { contrastRatio, readableTextOn, relativeLuminance } from "./colour";

describe("relativeLuminance", () => {
  it("is 0 for black and 1 for white", () => {
    expect(relativeLuminance("#000000")).toBe(0);
    expect(relativeLuminance("#FFFFFF")).toBe(1);
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white, in either order", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
  });

  it("is 1 for identical colours", () => {
    expect(contrastRatio("#2E2E6F", "#2E2E6F")).toBe(1);
  });

  it("matches WCAG for Azul Cornelder on white (about 12.1)", () => {
    expect(contrastRatio("#2E2E6F", "#FFFFFF")).toBeCloseTo(12.1, 1);
  });

  it("accepts lower-case hex", () => {
    expect(contrastRatio("#2e2e6f", "#ffffff")).toBeCloseTo(12.1, 1);
  });
});

describe("readableTextOn", () => {
  it("picks white on dark colours and near-black on light ones", () => {
    expect(readableTextOn("#2E2E6F")).toBe("#FFFFFF");
    expect(readableTextOn("#FF9012")).toBe("#1F140F");
    expect(readableTextOn("#FFFFFF")).toBe("#1F140F");
  });
});
