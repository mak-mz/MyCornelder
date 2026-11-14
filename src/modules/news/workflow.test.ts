import { describe, expect, it } from "vitest";
import { allowedTransitions, canTransition, transitionData } from "./workflow";

describe("allowedTransitions", () => {
  it("lets authors only send drafts to review and back", () => {
    expect(allowedTransitions("DRAFT", false)).toEqual(["IN_REVIEW"]);
    expect(allowedTransitions("IN_REVIEW", false)).toEqual(["DRAFT"]);
    expect(allowedTransitions("PUBLISHED", false)).toEqual([]);
  });

  it("lets publishers publish, schedule and archive", () => {
    expect(allowedTransitions("DRAFT", true)).toContain("PUBLISHED");
    expect(allowedTransitions("PUBLISHED", true)).toEqual(["ARCHIVED"]);
    expect(allowedTransitions("ARCHIVED", true)).toEqual(["DRAFT"]);
  });
});

describe("canTransition", () => {
  it("rejects authors publishing", () => {
    expect(canTransition("DRAFT", "PUBLISHED", false)).toBe(false);
    expect(canTransition("DRAFT", "PUBLISHED", true)).toBe(true);
  });
});

describe("transitionData", () => {
  const now = new Date("2026-11-13T10:00:00Z");

  it("stamps publishedAt when publishing and clears the schedule", () => {
    expect(transitionData("PUBLISHED", now, new Date())).toEqual({
      status: "PUBLISHED",
      publishedAt: now,
      scheduledFor: null,
      archivedAt: null,
    });
  });

  it("keeps the schedule when scheduling", () => {
    const later = new Date("2026-12-01T08:00:00Z");
    expect(transitionData("SCHEDULED", now, later)).toMatchObject({
      scheduledFor: later,
    });
  });

  it("stamps archivedAt when archiving", () => {
    expect(transitionData("ARCHIVED", now, null)).toEqual({
      status: "ARCHIVED",
      archivedAt: now,
    });
  });
});
