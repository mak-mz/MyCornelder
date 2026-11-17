import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  type MealChoiceCourse,
  availableChoices,
  isChoiceOpen,
} from "@/modules/meals/choice";
import {
  type MealCourse,
  MEAL_COURSES,
  type MenuDay,
  type WeeklyMenu,
} from "@/modules/meals/menu";
import { dayParts } from "./day-parts";
import { MealChoiceButtons } from "./meal-choice-buttons";

function Dishes({ dishes }: { dishes: readonly string[] }) {
  if (dishes.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="space-y-0.5">
      {dishes.map((dish, index) => (
        <li key={`${dish}-${index}`}>{dish}</li>
      ))}
    </ul>
  );
}

type RowState = "today" | "past" | "future";

/** The cell of the dish the viewer picked stands out in its row. */
const CHOSEN_CELL = "bg-accent/15 text-foreground font-semibold";

function isChosenCourse(course: MealCourse, chosen: MealChoiceCourse | null): boolean {
  return chosen !== null && course === chosen;
}

function rowState(day: MenuDay, today: string): RowState {
  if (day.date === today) return "today";
  return day.date < today ? "past" : "future";
}

interface MenuWeekTableProps {
  menu: WeeklyMenu;
  /** `YYYY-MM-DD`: this row is highlighted and earlier ones are dimmed. */
  today: string;
  /** The viewer's picks, `YYYY-MM-DD` → course. */
  choices: ReadonlyMap<string, MealChoiceCourse>;
}

/**
 * The week's menu as published, one row per day. Today's row stands out;
 * on small screens each day becomes a card.
 */
export async function MenuWeekTable({ menu, today, choices }: MenuWeekTableProps) {
  const [t, locale] = await Promise.all([getTranslations("menu"), getLocale()]);
  const choiceButtons = (day: MenuDay) => (
    <MealChoiceButtons
      date={day.date}
      dayLabel={dayParts(day.date, locale).long}
      available={availableChoices(day)}
      chosen={choices.get(day.date) ?? null}
      open={isChoiceOpen(day.date, today)}
    />
  );

  return (
    <div className="space-y-3">
      <div className="border-border bg-surface hidden overflow-x-auto rounded-lg border md:block">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-sidebar text-white">
            <tr>
              <th scope="col" className="w-36 px-3 py-2.5 font-medium">
                {t("day")}
              </th>
              {MEAL_COURSES.map((course) => (
                <th key={course} scope="col" className="px-3 py-2.5 font-medium">
                  {t(`courses.${course}`)}
                </th>
              ))}
              <th scope="col" className="px-3 py-2.5 font-medium">
                {t("choice.label")}
              </th>
            </tr>
          </thead>
          <tbody>
            {menu.days.map((day) => {
              const state = rowState(day, today);
              const { weekday, date } = dayParts(day.date, locale);
              const chosen = choices.get(day.date) ?? null;
              return (
                <tr
                  key={day.date}
                  aria-current={state === "today" ? "date" : undefined}
                  className={cn(
                    "border-border border-t align-top",
                    state === "today" &&
                      "bg-accent/10 shadow-[inset_4px_0_0_var(--color-accent)]",
                    state === "past" && "text-muted-foreground",
                  )}
                >
                  <th scope="row" className="px-3 py-2.5 font-medium">
                    <span className="block capitalize">{weekday}</span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {date}
                    </span>
                    {state === "today" ? (
                      <Badge variant="accent" className="mt-1 block w-fit">
                        {t("today")}
                      </Badge>
                    ) : null}
                  </th>
                  {MEAL_COURSES.map((course) => (
                    <td
                      key={course}
                      className={cn(
                        "px-3 py-2.5",
                        state === "today" && course.startsWith("main") && "font-semibold",
                        isChosenCourse(course, chosen) && CHOSEN_CELL,
                      )}
                    >
                      <Dishes dishes={day[course]} />
                    </td>
                  ))}
                  <td className="w-60 px-3 py-2.5">{choiceButtons(day)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ol className="space-y-3 md:hidden">
        {menu.days.map((day) => {
          const state = rowState(day, today);
          const { weekday, date } = dayParts(day.date, locale);
          const chosen = choices.get(day.date) ?? null;
          return (
            <li
              key={day.date}
              aria-current={state === "today" ? "date" : undefined}
              className={cn(
                "border-border bg-surface rounded-lg border p-3 text-sm",
                state === "today" && "border-accent bg-accent/10 border-2",
                state === "past" && "text-muted-foreground",
              )}
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="font-semibold capitalize">{weekday}</span>
                <span className="text-muted-foreground text-xs tabular-nums">{date}</span>
                {state === "today" ? <Badge variant="accent">{t("today")}</Badge> : null}
              </div>
              <dl className="grid grid-cols-[minmax(0,8rem)_1fr] gap-x-3 gap-y-1.5">
                {MEAL_COURSES.filter((course) => day[course].length > 0).map((course) => (
                  <div key={course} className="contents">
                    <dt className="text-muted-foreground text-xs">
                      {t(`courses.${course}`)}
                    </dt>
                    <dd
                      className={cn(
                        isChosenCourse(course, chosen) &&
                          `${CHOSEN_CELL} -mx-1 rounded px-1`,
                      )}
                    >
                      <Dishes dishes={day[course]} />
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3">{choiceButtons(day)}</div>
            </li>
          );
        })}
      </ol>

      {menu.note ? <p className="text-muted-foreground text-sm">{menu.note}</p> : null}
    </div>
  );
}
