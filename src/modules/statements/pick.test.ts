import { describe, expect, it } from "vitest";
import { pickWelcomeStatement } from "./pick";

const statements = [
  { id: "m", kind: "MISSION" as const },
  { id: "v", kind: "VISION" as const },
  { id: "t", kind: "TAGLINE" as const },
  { id: "a", kind: "VALUE" as const },
];

describe("pickWelcomeStatement", () => {
  it("returns null when there is nothing to show", () => {
    expect(pickWelcomeStatement([], () => 0)).toBeNull();
  });

  it("never picks the tagline", () => {
    const tagline = [{ id: "t", kind: "TAGLINE" as const }];
    expect(pickWelcomeStatement(tagline, () => 0)).toBeNull();
  });

  it("uses the random source to choose among mission, vision and values", () => {
    expect(pickWelcomeStatement(statements, () => 0)?.id).toBe("m");
    expect(pickWelcomeStatement(statements, () => 0.5)?.id).toBe("v");
    expect(pickWelcomeStatement(statements, () => 0.999)?.id).toBe("a");
  });
});
