import { describe, expect, it } from "vitest";
import {
  dailyCapsFromForm,
  ACTIVITY_RULE_KEYS,
  DEFAULT_DAILY_CAPS,
  activityKey,
  isActivityRuleKey,
  maputoDayBounds,
  resolveDailyCaps,
} from "./activity-rules";

describe("activityKey", () => {
  it("combines the rule and subject into a stable unique key", () => {
    expect(activityKey("pulse.post", "post_1")).toBe("pulse.post:post_1");
  });

  it("refuses an empty subject so two activities never share a key", () => {
    expect(() => activityKey("pulse.idea", "")).toThrow();
  });
});

describe("isActivityRuleKey", () => {
  it("accepts every seeded rule and rejects anything else", () => {
    for (const key of ACTIVITY_RULE_KEYS) expect(isActivityRuleKey(key)).toBe(true);
    expect(isActivityRuleKey("pulse.like")).toBe(false);
    expect(isActivityRuleKey("")).toBe(false);
  });
});

describe("resolveDailyCaps", () => {
  it("returns the defaults when nothing is saved", () => {
    expect(resolveDailyCaps(null)).toEqual(DEFAULT_DAILY_CAPS);
    expect(resolveDailyCaps(undefined)).toEqual(DEFAULT_DAILY_CAPS);
  });

  it("applies valid overrides, including 0 to switch a rule off", () => {
    const caps = resolveDailyCaps({ "pulse.post": 5, "pulse.idea": 0 });
    expect(caps["pulse.post"]).toBe(5);
    expect(caps["pulse.idea"]).toBe(0);
    expect(caps["pulse.event_attended"]).toBe(DEFAULT_DAILY_CAPS["pulse.event_attended"]);
  });

  it("ignores unknown keys, non-integers, negatives and absurd values", () => {
    const caps = resolveDailyCaps({
      "pulse.like": 9,
      "pulse.post": 1.5,
      "pulse.idea": -1,
      "pulse.recognition_received": 1000,
      "pulse.event_attended": "3",
    });
    expect(caps).toEqual(DEFAULT_DAILY_CAPS);
  });

  it("ignores arrays and primitives", () => {
    expect(resolveDailyCaps([1, 2])).toEqual(DEFAULT_DAILY_CAPS);
    expect(resolveDailyCaps("x")).toEqual(DEFAULT_DAILY_CAPS);
  });

  it("does not mutate the defaults", () => {
    resolveDailyCaps({ "pulse.post": 7 });
    expect(DEFAULT_DAILY_CAPS["pulse.post"]).toBe(2);
  });
});

describe("maputoDayBounds", () => {
  it("starts the day at 22:00 UTC of the previous date (Maputo is UTC+2)", () => {
    const { start, end } = maputoDayBounds(new Date("2026-11-16T10:00:00Z"));
    expect(start.toISOString()).toBe("2026-11-15T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-11-16T22:00:00.000Z");
  });

  it("puts 23:30 UTC into the next Maputo day", () => {
    const { start } = maputoDayBounds(new Date("2026-11-16T23:30:00Z"));
    expect(start.toISOString()).toBe("2026-11-16T22:00:00.000Z");
  });

  it("puts 21:59 UTC into the same Maputo day", () => {
    const { start } = maputoDayBounds(new Date("2026-11-16T21:59:59Z"));
    expect(start.toISOString()).toBe("2026-11-15T22:00:00.000Z");
  });
});

describe("dailyCapsFromForm", () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [key, value] of Object.entries(values)) data.set(key, value);
    return data;
  };
  const valid = {
    "pulse.post": "0",
    "pulse.idea": "2",
    "pulse.recognition_received": "3",
    "pulse.event_attended": "50",
  };

  it("reads one whole number per rule, zero and the maximum included", () => {
    expect(dailyCapsFromForm(form(valid))).toEqual({
      "pulse.post": 0,
      "pulse.idea": 2,
      "pulse.recognition_received": 3,
      "pulse.event_attended": 50,
    });
  });

  it("refuses missing, fractional, negative or too large values", () => {
    expect(dailyCapsFromForm(form({ ...valid, "pulse.idea": "" }))).toBeNull();
    expect(dailyCapsFromForm(form({ ...valid, "pulse.idea": "1.5" }))).toBeNull();
    expect(dailyCapsFromForm(form({ ...valid, "pulse.idea": "-1" }))).toBeNull();
    expect(dailyCapsFromForm(form({ ...valid, "pulse.idea": "51" }))).toBeNull();
  });
});
