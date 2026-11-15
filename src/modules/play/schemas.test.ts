import { describe, expect, it } from "vitest";
import { validationFor } from "./kinds";
import {
  adjustmentSchema,
  badgeSchema,
  bonusSchema,
  challengeSchema,
  questionSchema,
  reviewSchema,
} from "./schemas";

const challenge = {
  title: "Quiz do Corredor da Beira",
  description: "Teste os seus conhecimentos sobre o Corredor da Beira.",
  categoryId: "play_cat_knowledge",
  type: "QUIZ",
  scope: "INDIVIDUAL",
  validationMethod: "QUIZ",
  xpReward: "100",
  startsAt: "2026-11-15T08:00",
  endsAt: "2026-11-30T17:00",
  maxParticipants: "",
  passingScore: "70",
  maxAttempts: "3",
};

describe("challengeSchema", () => {
  it("parses Maputo dates and empty optional numbers", () => {
    const parsed = challengeSchema.parse(challenge);
    expect(parsed.startsAt.toISOString()).toBe("2026-11-15T06:00:00.000Z");
    expect(parsed.maxParticipants).toBeNull();
    expect(parsed.isFeatured).toBe(false);
  });

  it("rejects an end before the start", () => {
    const result = challengeSchema.safeParse({
      ...challenge,
      endsAt: "2026-11-01T08:00",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("ends_before_start");
  });

  it("rejects XP outside the allowed range", () => {
    expect(challengeSchema.safeParse({ ...challenge, xpReward: "-5" }).success).toBe(
      false,
    );
    expect(challengeSchema.safeParse({ ...challenge, xpReward: "20000" }).success).toBe(
      false,
    );
  });
});

describe("validationFor", () => {
  it("forces quizzes to automatic and participation to approval", () => {
    expect(validationFor("QUIZ", "APPROVAL")).toBe("QUIZ");
    expect(validationFor("PARTICIPATION", "QUIZ")).toBe("APPROVAL");
    expect(validationFor("KNOWLEDGE", "QUIZ")).toBe("QUIZ");
    expect(validationFor("KNOWLEDGE", "APPROVAL")).toBe("APPROVAL");
  });
});

describe("questionSchema", () => {
  it("drops empty option slots and keeps the answer in range", () => {
    const parsed = questionSchema.parse({
      challengeId: "c1",
      prompt: "Onde fica o Porto da Beira?",
      kind: "SINGLE_CHOICE",
      options: ["Beira", "Maputo", "", " "],
      correctIndex: "0",
    });
    expect(parsed.options).toEqual(["Beira", "Maputo"]);
  });

  it("rejects a correct answer pointing at an empty option", () => {
    const result = questionSchema.safeParse({
      challengeId: "c1",
      prompt: "Onde fica o Porto da Beira?",
      kind: "SINGLE_CHOICE",
      options: ["Beira", "Maputo", ""],
      correctIndex: "2",
    });
    expect(result.success).toBe(false);
  });
});

describe("reviewSchema", () => {
  it("requires a reason to reject, not to approve", () => {
    expect(
      reviewSchema.safeParse({ participationId: "p", decision: "APPROVED" }).success,
    ).toBe(true);
    expect(
      reviewSchema.safeParse({
        participationId: "p",
        decision: "REJECTED",
        reviewNote: "",
      }).success,
    ).toBe(false);
    expect(
      reviewSchema.safeParse({
        participationId: "p",
        decision: "REJECTED",
        reviewNote: "Sem comprovativo",
      }).success,
    ).toBe(true);
  });
});

describe("bonus and adjustment schemas", () => {
  it("limits bonus XP to 1–1000 and requires a reason", () => {
    expect(
      bonusSchema.safeParse({
        userId: "u",
        points: "50",
        reason: "Apoio na Légua da Beira",
      }).success,
    ).toBe(true);
    expect(
      bonusSchema.safeParse({ userId: "u", points: "0", reason: "Apoio na Légua" })
        .success,
    ).toBe(false);
    expect(
      bonusSchema.safeParse({ userId: "u", points: "5000", reason: "Apoio na Légua" })
        .success,
    ).toBe(false);
    expect(
      bonusSchema.safeParse({ userId: "u", points: "50", reason: "ok" }).success,
    ).toBe(false);
  });

  it("allows negative corrections but never zero", () => {
    expect(
      adjustmentSchema.safeParse({
        entryId: "e",
        points: "-100",
        reason: "Participação duplicada",
      }).success,
    ).toBe(true);
    expect(
      adjustmentSchema.safeParse({
        entryId: "e",
        points: "0",
        reason: "Participação duplicada",
      }).success,
    ).toBe(false);
  });
});

describe("badgeSchema", () => {
  it("needs a category for category badges", () => {
    const base = {
      name: "Guardião Verde",
      description: "Três iniciativas de sustentabilidade.",
      icon: "leaf",
      criterion: "CATEGORY_COMPLETIONS",
      threshold: "3",
      isActive: "on",
    };
    expect(badgeSchema.safeParse(base).success).toBe(false);
    expect(
      badgeSchema.safeParse({ ...base, categoryId: "play_cat_sustainability" }).success,
    ).toBe(true);
    expect(
      badgeSchema.safeParse({ ...base, icon: "not-an-icon", categoryId: "x" }).success,
    ).toBe(false);
  });
});
