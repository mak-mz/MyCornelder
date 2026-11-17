import { describe, expect, it } from "vitest";
import {
  availableChoices,
  choiceError,
  chosenMeal,
  isChoiceCourse,
  isChoiceOpen,
} from "./choice";
import type { MenuDay } from "./menu";

const TUESDAY: MenuDay = {
  date: "2026-11-17",
  main1: ["Iscas à Chin Won"],
  main2: ["Caril de peixe"],
  side1: ["Arroz feijão verde", "Arroz branco"],
  side2: ["Salada", "Xima"],
  diet: ["Peixe cozido com legumes e batata cozida"],
};

describe("isChoiceCourse", () => {
  it("accepts the two main dishes and the diet, nothing else", () => {
    expect(["main1", "main2", "diet"].every(isChoiceCourse)).toBe(true);
    expect(isChoiceCourse("side1")).toBe(false);
    expect(isChoiceCourse(undefined)).toBe(false);
  });
});

describe("isChoiceOpen", () => {
  it("is open today and later, closed for past days", () => {
    expect(isChoiceOpen("2026-11-17", "2026-11-17")).toBe(true);
    expect(isChoiceOpen("2026-11-18", "2026-11-17")).toBe(true);
    expect(isChoiceOpen("2026-11-16", "2026-11-17")).toBe(false);
  });
});

describe("choiceError", () => {
  it("allows an offered dish today", () => {
    expect(choiceError(TUESDAY, "main2", "2026-11-17")).toBeNull();
  });

  it("refuses a missing day, a past day and an empty option", () => {
    expect(choiceError(null, "main1", "2026-11-17")).toBe("no_menu");
    expect(choiceError(TUESDAY, "main1", "2026-11-18")).toBe("closed");
    expect(choiceError({ ...TUESDAY, diet: [] }, "diet", "2026-11-17")).toBe(
      "unavailable",
    );
  });
});

describe("availableChoices", () => {
  it("lists only the options the day offers", () => {
    expect(availableChoices({ ...TUESDAY, main2: [] })).toEqual(["main1", "diet"]);
  });
});

describe("chosenMeal", () => {
  it("adds the day's sides to a main dish", () => {
    expect(chosenMeal(TUESDAY, "main1")).toEqual({
      course: "main1",
      dishes: ["Iscas à Chin Won"],
      sides: ["Arroz feijão verde", "Arroz branco", "Salada", "Xima"],
    });
  });

  it("shows the diet dish on its own", () => {
    expect(chosenMeal(TUESDAY, "diet")?.sides).toEqual([]);
  });

  it("is null when the chosen option is no longer on the menu", () => {
    expect(chosenMeal({ ...TUESDAY, main2: [] }, "main2")).toBeNull();
  });
});
