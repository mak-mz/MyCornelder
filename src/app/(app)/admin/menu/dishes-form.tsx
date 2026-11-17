"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { dayParts } from "@/components/meals/day-parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveMenuDishesAction } from "@/modules/meals/actions";
import {
  MAX_NOTE_LENGTH,
  MEAL_COURSES,
  type WeeklyMenu,
  dayFor,
  dishFieldName,
} from "@/modules/meals/menu";

const initialState: ActionResult = { ok: false, error: "" };

interface DishesFormProps {
  menuId: string;
  /** Every date the menu covers, `YYYY-MM-DD`. */
  dates: readonly string[];
  menu: WeeklyMenu | null;
}

/** One textarea per day and course, filled with what was read from the file. */
export function DishesForm({ menuId, dates, menu }: DishesFormProps) {
  const t = useTranslations("admin.menu");
  const tMenu = useTranslations("menu");
  const locale = useLocale();
  const [state, formAction, pending] = useActionState(
    saveMenuDishesAction.bind(null, menuId),
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <p className="text-muted-foreground text-sm">{t("dishesHint")}</p>
      <div className="space-y-4">
        {dates.map((date) => {
          const day = dayFor(menu, date);
          const { long } = dayParts(date, locale);
          return (
            <fieldset key={date} className="border-border rounded-lg border p-3">
              <legend className="px-1 text-sm font-semibold first-letter:uppercase">
                {long}
              </legend>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {MEAL_COURSES.map((course) => {
                  const id = `dish-${dishFieldName(date, course)}`;
                  return (
                    <div key={course} className="space-y-1">
                      <label htmlFor={id} className="text-muted-foreground block text-xs">
                        {tMenu(`courses.${course}`)}
                      </label>
                      <Textarea
                        id={id}
                        name={dishFieldName(date, course)}
                        defaultValue={day?.[course].join("\n") ?? ""}
                        rows={3}
                        className="text-sm"
                      />
                    </div>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      <div className="space-y-1">
        <label htmlFor="menu-note" className="text-sm font-medium">
          {t("fields.note")}
        </label>
        <Textarea
          id="menu-note"
          name="note"
          defaultValue={menu?.note ?? ""}
          maxLength={MAX_NOTE_LENGTH}
          rows={2}
        />
      </div>
      <Button type="submit" variant="accent" disabled={pending} aria-busy={pending}>
        {t("saveDishes")}
      </Button>
    </form>
  );
}
