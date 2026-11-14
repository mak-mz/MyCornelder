import { describe, expect, it } from "vitest";
import { buildPageMeta, parsePageRequest } from "./pagination";

describe("parsePageRequest", () => {
  it("defaults to page 1 with the default size", () => {
    expect(parsePageRequest({})).toEqual({ page: 1, pageSize: 20, skip: 0, take: 20 });
  });

  it("clamps invalid and out-of-range values", () => {
    expect(parsePageRequest({ page: "-3", pageSize: "9999" })).toMatchObject({
      page: 1,
      pageSize: 100,
    });
    expect(parsePageRequest({ page: "abc" }).page).toBe(1);
  });

  it("computes skip from the page", () => {
    expect(parsePageRequest({ page: "3", pageSize: "10" })).toEqual({
      page: 3,
      pageSize: 10,
      skip: 20,
      take: 10,
    });
  });

  it("takes the first value when a param repeats", () => {
    expect(parsePageRequest({ page: ["2", "7"] }).page).toBe(2);
  });
});

describe("buildPageMeta", () => {
  it("derives totals and navigation flags", () => {
    const meta = buildPageMeta(parsePageRequest({ page: "2", pageSize: "10" }), 25);
    expect(meta).toEqual({
      page: 2,
      pageSize: 10,
      total: 25,
      totalPages: 3,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it("never reports fewer than one page", () => {
    expect(buildPageMeta(parsePageRequest({}), 0).totalPages).toBe(1);
  });
});
