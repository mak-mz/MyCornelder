import type { MenuDay } from "./menu";

/** What a person can pick for the day: one main dish or the diet dish. */
export const CHOOSABLE_COURSES = ["main1", "main2", "diet"] as const;
export type MealChoiceCourse = (typeof CHOOSABLE_COURSES)[number];

export function isChoiceCourse(value: unknown): value is MealChoiceCourse {
  return (
    typeof value === "string" && (CHOOSABLE_COURSES as readonly string[]).includes(value)
  );
}

/** Choices are open for today and the days ahead (`YYYY-MM-DD` compare as text). */
export function isChoiceOpen(date: string, today: string): boolean {
  return date >= today;
}

/** The options that day actually offers (an empty cell cannot be picked). */
export function availableChoices(day: MenuDay): MealChoiceCourse[] {
  return CHOOSABLE_COURSES.filter((course) => day[course].length > 0);
}

/** Why a pick cannot be saved, as a message code, or null when it is fine. */
export function choiceError(
  day: MenuDay | null,
  course: MealChoiceCourse,
  today: string,
): "no_menu" | "closed" | "unavailable" | null {
  if (!day) return "no_menu";
  if (!isChoiceOpen(day.date, today)) return "closed";
  if (!availableChoices(day).includes(course)) return "unavailable";
  return null;
}

/** What to show for a pick: the dish and, for a main dish, the day's sides. */
export interface ChosenMeal {
  course: MealChoiceCourse;
  dishes: string[];
  /** Empty for the diet dish, which comes with its own sides. */
  sides: string[];
}

export function chosenMeal(day: MenuDay, course: MealChoiceCourse): ChosenMeal | null {
  if (!availableChoices(day).includes(course)) return null;
  return {
    course,
    dishes: [...day[course]],
    sides: course === "diet" ? [] : [...day.side1, ...day.side2],
  };
}
