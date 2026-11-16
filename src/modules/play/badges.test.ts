import { describe, expect, it } from "vitest";
import {
  type BadgeRule,
  type HeldBadge,
  featuredBadges,
  newlyEarnedBadgeIds,
  statsFromCompletions,
} from "./badges";
import { maputoMonthKey } from "./ranking";

const rule = (overrides: Partial<BadgeRule>): BadgeRule => ({
  id: "badge",
  criterion: "TOTAL_COMPLETIONS",
  threshold: 1,
  categoryId: null,
  isActive: true,
  ...overrides,
});

const RULES: BadgeRule[] = [
  rule({ id: "first", criterion: "TOTAL_COMPLETIONS", threshold: 1 }),
  rule({
    id: "safety",
    criterion: "CATEGORY_COMPLETIONS",
    categoryId: "safe",
    threshold: 3,
  }),
  rule({ id: "team", criterion: "TEAM_COMPLETIONS", threshold: 1 }),
  rule({ id: "consistency", criterion: "ACTIVE_MONTHS", threshold: 3 }),
  rule({ id: "xp", criterion: "TOTAL_XP", threshold: 500 }),
  rule({ id: "manual", criterion: "MANUAL" }),
  rule({ id: "inactive", isActive: false }),
];

const completion = (date: string, categoryId: string, isTeam = false) => ({
  completedAt: new Date(date),
  categoryId,
  isTeam,
});

describe("newlyEarnedBadgeIds", () => {
  it("awards Primeiro Passo after the first validated challenge", () => {
    const stats = statsFromCompletions(
      [completion("2026-10-02T10:00:00Z", "know")],
      100,
      maputoMonthKey,
    );
    expect(newlyEarnedBadgeIds(RULES, stats, new Set())).toEqual(["first"]);
  });

  it("requires the category threshold", () => {
    const two = statsFromCompletions(
      [
        completion("2026-10-02T10:00:00Z", "safe"),
        completion("2026-10-03T10:00:00Z", "safe"),
      ],
      200,
      maputoMonthKey,
    );
    expect(newlyEarnedBadgeIds(RULES, two, new Set(["first"]))).toEqual([]);
    const three = statsFromCompletions(
      [
        completion("2026-10-02T10:00:00Z", "safe"),
        completion("2026-10-03T10:00:00Z", "safe"),
        completion("2026-10-04T10:00:00Z", "safe"),
      ],
      300,
      maputoMonthKey,
    );
    expect(newlyEarnedBadgeIds(RULES, three, new Set(["first"]))).toEqual(["safety"]);
  });

  it("counts team challenges, distinct months and total XP", () => {
    const stats = statsFromCompletions(
      [
        completion("2026-08-10T10:00:00Z", "a", true),
        completion("2026-09-10T10:00:00Z", "b"),
        completion("2026-10-10T10:00:00Z", "c"),
      ],
      600,
      maputoMonthKey,
    );
    expect(newlyEarnedBadgeIds(RULES, stats, new Set(["first"])).sort()).toEqual([
      "consistency",
      "team",
      "xp",
    ]);
  });

  it("uses Maputo months: 31 Oct 23:30 UTC is already November", () => {
    const stats = statsFromCompletions(
      [completion("2026-10-31T23:30:00Z", "a"), completion("2026-11-01T08:00:00Z", "a")],
      0,
      maputoMonthKey,
    );
    expect(stats.activeMonths).toBe(1);
  });

  it("never re-awards held, manual or inactive badges", () => {
    const stats = statsFromCompletions(
      [completion("2026-10-02T10:00:00Z", "know")],
      100,
      maputoMonthKey,
    );
    expect(newlyEarnedBadgeIds(RULES, stats, new Set(["first"]))).toEqual([]);
  });
});

describe("featuredBadges", () => {
  const held = (id: string, holders: number, day: number): HeldBadge => ({
    id,
    name: id,
    icon: "award",
    holders,
    awardedAt: new Date(Date.UTC(2026, 10, day)),
  });

  it("puts the rarest badges first", () => {
    const list = [held("common", 30, 1), held("rare", 2, 1), held("mid", 10, 1)];
    expect(featuredBadges(list).map((b) => b.id)).toEqual(["rare", "mid", "common"]);
  });

  it("breaks ties by the most recently earned", () => {
    const list = [held("older", 5, 1), held("newer", 5, 9)];
    expect(featuredBadges(list).map((b) => b.id)).toEqual(["newer", "older"]);
  });

  it("keeps at most the limit and leaves the input untouched", () => {
    const list = [held("a", 1, 1), held("b", 2, 1), held("c", 3, 1), held("d", 4, 1)];
    expect(featuredBadges(list)).toHaveLength(3);
    expect(list.map((b) => b.id)).toEqual(["a", "b", "c", "d"]);
  });
});
