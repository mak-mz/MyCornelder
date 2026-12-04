import { describe, expect, it } from "vitest";
import { parseCardFilters } from "./admin-filters";

describe("parseCardFilters", () => {
  it("keeps valid filters", () => {
    expect(
      parseCardFilters({
        q: "  ana ",
        departmentId: "cmdep01",
        locationId: "cmloc01",
        status: "SUSPENDED",
      }),
    ).toEqual({
      q: "ana",
      departmentId: "cmdep01",
      locationId: "cmloc01",
      status: "SUSPENDED",
    });
  });

  it("accepts NONE for people without a card and PENDING for unpublished cards", () => {
    expect(parseCardFilters({ status: "NONE" }).status).toBe("NONE");
    expect(parseCardFilters({ status: "PENDING" }).status).toBe("PENDING");
  });

  it("drops unknown statuses, malformed ids and empty values", () => {
    expect(
      parseCardFilters({
        q: "   ",
        departmentId: "x'; drop",
        locationId: "",
        status: "DELETED",
      }),
    ).toEqual({});
  });

  it("takes the first of repeated values and caps the search text", () => {
    const filters = parseCardFilters({
      q: ["a".repeat(150), "b"],
      status: ["ACTIVE", "DRAFT"],
    });
    expect(filters.q).toHaveLength(100);
    expect(filters.status).toBe("ACTIVE");
  });
});
