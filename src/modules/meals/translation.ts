import type { FieldValues } from "@/modules/translations/fields";
import { MEAL_COURSES, type MealCourse, type WeeklyMenu } from "./menu";

/**
 * A weekly menu as flat translatable fields: the admin's notes, the note read
 * from the file, and one field per dish (`2026-11-17.main1.0`).
 */

export function menuDishKey(date: string, course: MealCourse, index: number): string {
  return `${date}.${course}.${index}`;
}

export function menuSourceFields(
  notes: string | null,
  menu: WeeklyMenu | null,
): FieldValues {
  const fields: FieldValues = {};
  if (notes?.trim()) fields.notes = notes;
  if (menu?.note?.trim()) fields.menuNote = menu.note;
  for (const day of menu?.days ?? []) {
    for (const course of MEAL_COURSES) {
      day[course].forEach((dish, index) => {
        if (dish.trim()) fields[menuDishKey(day.date, course, index)] = dish;
      });
    }
  }
  return fields;
}

function pick(english: FieldValues, key: string, fallback: string): string {
  const value = english[key];
  return typeof value === "string" && value.trim() !== "" ? value : fallback;
}

/** A copy of the menu with each dish in English where a translation exists. */
export function translateMenu(menu: WeeklyMenu, english: FieldValues): WeeklyMenu {
  return {
    note: menu.note === null ? null : pick(english, "menuNote", menu.note),
    days: menu.days.map((day) => {
      const translated = { ...day };
      for (const course of MEAL_COURSES) {
        translated[course] = day[course].map((dish, index) =>
          pick(english, menuDishKey(day.date, course, index), dish),
        );
      }
      return translated;
    }),
  };
}
