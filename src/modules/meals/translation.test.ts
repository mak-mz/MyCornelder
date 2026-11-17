import { describe, expect, it } from "vitest";
import type { WeeklyMenu } from "./menu";
import { menuSourceFields, translateMenu } from "./translation";

const MENU: WeeklyMenu = {
  note: "Sujeito a alterações",
  days: [
    {
      date: "2026-11-17",
      main1: ["Caril de peixe"],
      main2: [],
      side1: ["Arroz", "Xima"],
      side2: [],
      diet: ["Peixe cozido"],
    },
  ],
};

describe("menuSourceFields", () => {
  it("flattens notes and every dish into one field each", () => {
    expect(menuSourceFields("Nota do RH", MENU)).toEqual({
      notes: "Nota do RH",
      menuNote: "Sujeito a alterações",
      "2026-11-17.main1.0": "Caril de peixe",
      "2026-11-17.side1.0": "Arroz",
      "2026-11-17.side1.1": "Xima",
      "2026-11-17.diet.0": "Peixe cozido",
    });
  });

  it("is empty without notes or dishes", () => {
    expect(menuSourceFields(null, null)).toEqual({});
  });
});

describe("translateMenu", () => {
  it("replaces the translated dishes and keeps the rest in Portuguese", () => {
    const result = translateMenu(MENU, {
      menuNote: "Subject to change",
      "2026-11-17.main1.0": "Fish curry",
      "2026-11-17.side1.0": "Rice",
    });
    expect(result.note).toBe("Subject to change");
    expect(result.days[0]?.main1).toEqual(["Fish curry"]);
    expect(result.days[0]?.side1).toEqual(["Rice", "Xima"]);
    expect(result.days[0]?.diet).toEqual(["Peixe cozido"]);
    expect(MENU.days[0]?.main1).toEqual(["Caril de peixe"]);
  });
});
