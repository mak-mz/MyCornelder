"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/principal";
import { toDateInput } from "@/lib/format";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { maputoToday } from "@/modules/dashboard/queries";
import { choiceError, isChoiceCourse, isChoiceOpen } from "./choice";
import { getMenuDay } from "./queries";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The widget on every page shows the pick, so refresh the whole layout. */
function refresh(): void {
  revalidatePath("/", "layout");
}

/**
 * Saves the viewer's pick for one day. Refused quietly (and logged) when the
 * day has passed or the option is not on that day's menu.
 */
export async function chooseMealAction(date: string, course: string): Promise<void> {
  const user = await requireUser();
  if (!DATE_PATTERN.test(date) || !isChoiceCourse(course)) return;
  const today = toDateInput(maputoToday(new Date()));
  const problem = choiceError(await getMenuDay(date), course, today);
  if (problem) {
    logger.warn("menu.choice_refused", { date, course, problem });
    return;
  }
  const day = new Date(`${date}T00:00:00Z`);
  await db.mealChoice.upsert({
    where: { userId_date: { userId: user.id, date: day } },
    update: { course },
    create: { userId: user.id, date: day, course },
  });
  refresh();
}

/** Removes the viewer's pick for one day (today or later). */
export async function clearMealChoiceAction(date: string): Promise<void> {
  const user = await requireUser();
  if (!DATE_PATTERN.test(date)) return;
  if (!isChoiceOpen(date, toDateInput(maputoToday(new Date())))) return;
  await db.mealChoice.deleteMany({
    where: { userId: user.id, date: new Date(`${date}T00:00:00Z`) },
  });
  refresh();
}
