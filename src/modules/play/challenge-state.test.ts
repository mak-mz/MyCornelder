import { describe, expect, it } from "vitest";
import {
  type ChallengeTiming,
  challengeState,
  effectiveXp,
  isDeadlineApproaching,
  participationBlock,
} from "./challenge-state";

const NOW = new Date("2026-11-15T10:00:00Z");
const timing = (overrides: Partial<ChallengeTiming>): ChallengeTiming => ({
  publication: "PUBLISHED",
  startsAt: new Date("2026-11-01T00:00:00Z"),
  endsAt: new Date("2026-11-30T00:00:00Z"),
  closedAt: null,
  ...overrides,
});

describe("challengeState", () => {
  it("derives every state from publication and dates", () => {
    expect(challengeState(timing({ publication: "DRAFT" }), NOW)).toBe("draft");
    expect(
      challengeState(
        timing({ startsAt: new Date("2026-12-01T00:00:00Z"), endsAt: null }),
        NOW,
      ),
    ).toBe("scheduled");
    expect(challengeState(timing({}), NOW)).toBe("active");
    expect(
      challengeState(timing({ endsAt: new Date("2026-11-10T00:00:00Z") }), NOW),
    ).toBe("ended");
    expect(
      challengeState(timing({ closedAt: new Date("2026-11-14T00:00:00Z") }), NOW),
    ).toBe("closed");
  });

  it("keeps an open-ended challenge active", () => {
    expect(challengeState(timing({ endsAt: null }), NOW)).toBe("active");
  });
});

describe("participationBlock", () => {
  const base = {
    state: "active" as const,
    ownStatus: null,
    takenPlaces: 0,
    maxParticipants: null,
  };

  it("allows a first participation in an active challenge", () => {
    expect(participationBlock(base)).toBeNull();
  });

  it("blocks duplicates while pending or approved", () => {
    expect(participationBlock({ ...base, ownStatus: "PENDING" })).toBe(
      "already_participating",
    );
    expect(participationBlock({ ...base, ownStatus: "APPROVED" })).toBe(
      "already_participating",
    );
  });

  it("allows resubmitting after a rejection", () => {
    expect(participationBlock({ ...base, ownStatus: "REJECTED" })).toBeNull();
  });

  it("enforces the participant limit", () => {
    expect(participationBlock({ ...base, takenPlaces: 10, maxParticipants: 10 })).toBe(
      "full",
    );
    expect(
      participationBlock({ ...base, takenPlaces: 9, maxParticipants: 10 }),
    ).toBeNull();
  });

  it("blocks challenges that are not active", () => {
    expect(participationBlock({ ...base, state: "ended" })).toBe("not_active");
    expect(participationBlock({ ...base, state: "scheduled" })).toBe("not_active");
  });
});

describe("effectiveXp", () => {
  it("follows an active scoring rule, else the challenge's own XP", () => {
    expect(effectiveXp({ xpReward: 80, scoringRule: { xp: 150, isActive: true } })).toBe(
      150,
    );
    expect(effectiveXp({ xpReward: 80, scoringRule: { xp: 150, isActive: false } })).toBe(
      80,
    );
    expect(effectiveXp({ xpReward: 80, scoringRule: null })).toBe(80);
  });
});

describe("isDeadlineApproaching", () => {
  it("is true within 48 hours of the deadline of an active challenge", () => {
    expect(
      isDeadlineApproaching(timing({ endsAt: new Date("2026-11-16T10:00:00Z") }), NOW),
    ).toBe(true);
    expect(
      isDeadlineApproaching(timing({ endsAt: new Date("2026-11-20T10:00:00Z") }), NOW),
    ).toBe(false);
    expect(isDeadlineApproaching(timing({ endsAt: null }), NOW)).toBe(false);
  });
});
