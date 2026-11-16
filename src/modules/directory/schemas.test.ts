import { describe, expect, it } from "vitest";
import { parseDirectorySort } from "./schemas";

describe("parseDirectorySort", () => {
  it("accepts the known orders", () => {
    expect(parseDirectorySort("surname")).toBe("surname");
    expect(parseDirectorySort("employeeNo")).toBe("employeeNo");
  });

  it("falls back to surname when the param is missing or unknown", () => {
    expect(parseDirectorySort(undefined)).toBe("surname");
    expect(parseDirectorySort("salary")).toBe("surname");
  });
});
