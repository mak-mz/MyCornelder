import { describe, expect, it } from "vitest";
import { levelProgress, reachedNewLevel, validateLevelLadder } from "./levels";

const LEVELS = [
  { name: "Iniciante", minimumXp: 0, displayOrder: 1, icon: "sprout" },
  { name: "Explorador", minimumXp: 250, displayOrder: 2, icon: "compass" },
  { name: "Participante", minimumXp: 600, displayOrder: 3, icon: "users" },
  { name: "Contribuidor", minimumXp: 1000, displayOrder: 4, icon: "hand-helping" },
  { name: "Embaixador", minimumXp: 1800, displayOrder: 5, icon: "flag" },
  { name: "Campeão CdM", minimumXp: 3000, displayOrder: 6, icon: "trophy" },
];

describe("levelProgress", () => {
  it("starts everyone at Iniciante", () => {
    const progress = levelProgress(0, LEVELS);
    expect(progress.current.name).toBe("Iniciante");
    expect(progress.next?.name).toBe("Explorador");
    expect(progress.remaining).toBe(250);
    expect(progress.percent).toBe(0);
  });

  it("reaches a level exactly at its threshold", () => {
    expect(levelProgress(250, LEVELS).current.name).toBe("Explorador");
    expect(levelProgress(249, LEVELS).current.name).toBe("Iniciante");
  });

  it("measures progress between the current and the next level", () => {
    // Participante (600) → Contribuidor (1000): 800 XP is half way.
    const progress = levelProgress(800, LEVELS);
    expect(progress.current.name).toBe("Participante");
    expect(progress.percent).toBe(50);
    expect(progress.remaining).toBe(200);
  });

  it("caps at the top level", () => {
    const progress = levelProgress(5000, LEVELS);
    expect(progress.current.name).toBe("Campeão CdM");
    expect(progress.next).toBeNull();
    expect(progress.percent).toBe(100);
    expect(progress.remaining).toBe(0);
  });

  it("does not depend on the order levels are stored in", () => {
    expect(levelProgress(1900, [...LEVELS].reverse()).current.name).toBe("Embaixador");
  });

  it("treats negative balances (after corrections) as zero", () => {
    expect(levelProgress(-50, LEVELS).current.name).toBe("Iniciante");
  });
});

describe("reachedNewLevel", () => {
  it("is true only when the level goes up", () => {
    expect(reachedNewLevel(200, 300, LEVELS)).toBe(true);
    expect(reachedNewLevel(300, 400, LEVELS)).toBe(false);
    expect(reachedNewLevel(300, 100, LEVELS)).toBe(false);
  });
});

describe("validateLevelLadder", () => {
  it("accepts the default ladder", () => {
    expect(validateLevelLadder(LEVELS)).toBeNull();
  });

  it("requires a level at 0 XP and distinct thresholds", () => {
    expect(validateLevelLadder([])).toBe("empty");
    expect(validateLevelLadder(LEVELS.slice(1))).toBe("first_not_zero");
    expect(validateLevelLadder([...LEVELS, { ...LEVELS[1]!, displayOrder: 7 }])).toBe(
      "duplicate_threshold",
    );
  });
});
