import { Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import type { MealChoiceCourse } from "@/modules/meals/choice";
import { chooseMealAction, clearMealChoiceAction } from "@/modules/meals/choice-actions";

interface MealChoiceButtonsProps {
  /** `YYYY-MM-DD` */
  date: string;
  /** Read out with each button, e.g. "terça-feira, 17 de novembro". */
  dayLabel: string;
  available: readonly MealChoiceCourse[];
  chosen: MealChoiceCourse | null;
  /** False for past days: the pick is shown but can no longer change. */
  open: boolean;
}

/**
 * One button per option on the day's menu; the picked one is filled. Plain
 * forms, so a pick works before the page's JavaScript has loaded.
 */
export async function MealChoiceButtons({
  date,
  dayLabel,
  available,
  chosen,
  open,
}: MealChoiceButtonsProps) {
  const t = await getTranslations("menu.choice");
  if (!open) {
    return chosen ? (
      <p className="text-muted-foreground text-xs">
        {t("past", { option: t(`options.${chosen}`) })}
      </p>
    ) : null;
  }
  if (available.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={t("label")}
      className="flex flex-wrap items-center gap-1"
    >
      {available.map((course) => {
        const isChosen = course === chosen;
        return (
          <form key={course} action={chooseMealAction.bind(null, date, course)}>
            <button
              type="submit"
              aria-pressed={isChosen}
              aria-label={t("choose", { option: t(`options.${course}`), day: dayLabel })}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                isChosen
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-surface hover:border-accent hover:text-accent",
              )}
            >
              {isChosen ? <Check className="size-3" aria-hidden="true" /> : null}
              {t(`options.${course}`)}
            </button>
          </form>
        );
      })}
      {chosen ? (
        <form action={clearMealChoiceAction.bind(null, date)}>
          <button
            type="submit"
            className="text-muted-foreground hover:text-foreground h-7 px-1.5 text-xs underline-offset-2 hover:underline"
          >
            {t("clear")}
          </button>
        </form>
      ) : null}
    </div>
  );
}
