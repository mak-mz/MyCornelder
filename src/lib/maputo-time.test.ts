import { describe, expect, it } from "vitest";
import {
  maputoDateTimeSchema,
  parseMaputoDateTime,
  toMaputoDateTimeLocal,
} from "./maputo-time";

describe("Maputo wall time", () => {
  it("reads a datetime-local value as Mozambique time (UTC+2), whatever the server zone", () => {
    expect(parseMaputoDateTime("2026-11-18T09:00")?.toISOString()).toBe(
      "2026-11-18T07:00:00.000Z",
    );
  });

  it("rejects values that are not a valid date and time", () => {
    expect(parseMaputoDateTime("2026-02-30T09:00")).toBeNull();
    expect(parseMaputoDateTime("amanhã")).toBeNull();
  });

  it("writes a date back as the same wall time", () => {
    expect(toMaputoDateTimeLocal(new Date("2026-11-18T07:00:00.000Z"))).toBe(
      "2026-11-18T09:00",
    );
    expect(toMaputoDateTimeLocal(null)).toBe("");
  });

  it("validates optional and required form fields", () => {
    const required = maputoDateTimeSchema(true);
    const optional = maputoDateTimeSchema(false);
    expect(required.safeParse("").success).toBe(false);
    expect(optional.parse("")).toBeNull();
    expect(optional.parse(undefined)).toBeNull();
    expect(required.parse("2026-01-01T00:30")?.toISOString()).toBe(
      "2025-12-31T22:30:00.000Z",
    );
  });
});
