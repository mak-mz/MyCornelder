import { UtensilsCrossed } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { type MealChoiceCourse, availableChoices } from "@/modules/meals/choice";
import type { MenuDay } from "@/modules/meals/menu";
import { dayParts } from "./day-parts";
import { MealChoiceButtons } from "./meal-choice-buttons";

function Course({
  label,
  dishes,
  prominent = false,
  chosen = false,
}: {
  label: string;
  dishes: readonly string[];
  prominent?: boolean;
  /** The viewer picked this dish: it stands out from the others. */
  chosen?: boolean;
}) {
  if (dishes.length === 0) return null;
  return (
    <div className={cn("min-w-0", chosen && "bg-accent/15 -m-1.5 rounded-md p-1.5")}>
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className={cn("mt-0.5", prominent ? "text-base font-semibold" : "text-sm")}>
        {dishes.join(" · ")}
      </dd>
    </div>
  );
}

interface TodayMealProps {
  day: MenuDay;
  /** The viewer's pick for today, if any. */
  chosen: MealChoiceCourse | null;
}

/** Today's dishes from the canteen menu, given pride of place, with the pick buttons. */
export async function TodayMeal({ day, chosen }: TodayMealProps) {
  const [t, locale] = await Promise.all([getTranslations("menu"), getLocale()]);
  const dayLabel = dayParts(day.date, locale).long;
  const sides = [...day.side1, ...day.side2];

  return (
    <section
      aria-labelledby="today-meal-heading"
      className="border-accent/40 bg-accent/5 flex flex-col gap-4 rounded-xl border-2 p-4 sm:flex-row sm:items-start sm:p-5"
    >
      <span className="bg-accent inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white">
        <UtensilsCrossed className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="today-meal-heading" className="text-lg font-semibold">
          {t("todayTitle")}
          <span className="text-muted-foreground ml-2 text-sm font-normal first-letter:uppercase">
            {dayLabel}
          </span>
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          <Course
            label={t("short.main1")}
            dishes={day.main1}
            prominent
            chosen={chosen === "main1"}
          />
          <Course
            label={t("short.main2")}
            dishes={day.main2}
            prominent
            chosen={chosen === "main2"}
          />
          <Course label={t("short.sides")} dishes={sides} />
          <Course label={t("short.diet")} dishes={day.diet} chosen={chosen === "diet"} />
        </dl>
        <div className="border-accent/20 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t pt-3">
          <span className="text-sm font-medium">{t("choice.label")}</span>
          <MealChoiceButtons
            date={day.date}
            dayLabel={dayLabel}
            available={availableChoices(day)}
            chosen={chosen}
            open
          />
          {chosen ? null : (
            <span className="text-muted-foreground text-xs">{t("choice.hint")}</span>
          )}
        </div>
      </div>
    </section>
  );
}
