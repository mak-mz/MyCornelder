import { describe, expect, it } from "vitest";
import {
  type MenuDay,
  cleanMenu,
  datesBetween,
  dayFor,
  dishFieldName,
  menuFromForm,
  menuSpan,
  parseStoredMenu,
} from "./menu";

const day = (date: string, main1: string[] = ["Frango grelhado"]): MenuDay => ({
  date,
  main1,
  main2: [],
  side1: [],
  side2: [],
  diet: [],
});

describe("parseStoredMenu", () => {
  it("sorts the days and drops empty ones", () => {
    const menu = parseStoredMenu({
      days: [day("2026-11-17"), day("2026-11-16"), day("2026-11-18", [])],
      note: "As sopas são servidas às segundas.",
    });
    expect(menu?.days.map((d) => d.date)).toEqual(["2026-11-16", "2026-11-17"]);
    expect(menu?.note).toBe("As sopas são servidas às segundas.");
  });

  it("returns null for anything that is not a menu", () => {
    expect(parseStoredMenu(null)).toBeNull();
    expect(parseStoredMenu({ days: [{ date: "16/11/2026" }], note: null })).toBeNull();
    expect(parseStoredMenu("menu")).toBeNull();
  });
});

describe("dayFor", () => {
  it("finds today's row by date", () => {
    const menu = parseStoredMenu({
      days: [day("2026-11-16"), day("2026-11-17", ["Iscas"])],
      note: null,
    });
    expect(dayFor(menu, "2026-11-17")?.main1).toEqual(["Iscas"]);
    expect(dayFor(menu, "2026-11-23")).toBeNull();
    expect(dayFor(null, "2026-11-17")).toBeNull();
  });
});

describe("menuSpan", () => {
  it("gives the first and last day", () => {
    const menu = parseStoredMenu({
      days: [day("2026-11-22"), day("2026-11-16")],
      note: null,
    });
    expect(menu && menuSpan(menu)).toEqual({ start: "2026-11-16", end: "2026-11-22" });
    expect(menuSpan({ days: [], note: null })).toBeNull();
  });
});

describe("datesBetween", () => {
  it("lists every day of the week, inclusive", () => {
    const dates = datesBetween(
      new Date("2026-11-16T00:00:00Z"),
      new Date("2026-11-22T00:00:00Z"),
    );
    expect(dates).toHaveLength(7);
    expect(dates[0]).toBe("2026-11-16");
    expect(dates.at(-1)).toBe("2026-11-22");
  });

  it("is empty when the end is before the start, and capped at a fortnight", () => {
    const start = new Date("2026-11-16T00:00:00Z");
    expect(datesBetween(start, new Date("2026-11-15T00:00:00Z"))).toEqual([]);
    expect(datesBetween(start, new Date("2027-01-16T00:00:00Z"))).toHaveLength(14);
  });
});

describe("cleanMenu", () => {
  it("keeps the good days when one has a bad date, and fills missing courses", () => {
    const menu = cleanMenu({
      days: [
        { date: "2026-11-16", main1: ["  Frango grelhado "], side2: ["", "Xima"] },
        { date: "Segunda-feira", main1: ["Peixe"] },
      ],
      note: "   ",
    });
    expect(menu.days).toEqual([{ ...day("2026-11-16"), side2: ["Xima"] }]);
    expect(menu.note).toBeNull();
  });
});

describe("menuFromForm", () => {
  it("reads one item per line and ignores dates outside the menu", () => {
    const form = new FormData();
    form.set(dishFieldName("2026-11-16", "main1"), "Frango grelhado\r\n\r\n");
    form.set(dishFieldName("2026-11-16", "side2"), "Salada\nSopa de peixe\nXima");
    form.set(dishFieldName("2026-11-30", "main1"), "Not part of this week");
    form.set("note", "  Sopas às segundas e sextas.  ");

    const menu = menuFromForm(form, ["2026-11-16", "2026-11-17"]);

    expect(menu.days).toHaveLength(1);
    expect(menu.days[0]?.main1).toEqual(["Frango grelhado"]);
    expect(menu.days[0]?.side2).toEqual(["Salada", "Sopa de peixe", "Xima"]);
    expect(menu.note).toBe("Sopas às segundas e sextas.");
  });

  it("cuts over-long text instead of failing", () => {
    const form = new FormData();
    form.set(dishFieldName("2026-11-16", "diet"), "x".repeat(500));
    const menu = menuFromForm(form, ["2026-11-16"]);
    expect(menu.days[0]?.diet[0]).toHaveLength(120);
    expect(menu.note).toBeNull();
  });
});
