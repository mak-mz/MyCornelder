import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MEAL_COURSES, type MenuDay, type WeeklyMenu } from "@/modules/meals/menu";
import { dayParts } from "./day-parts";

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

function rowState(day: MenuDay, today: string): RowState {
  if (day.date === today) return "today";
  return day.date < today ? "past" : "future";
}

interface MenuWeekTableProps {
  menu: WeeklyMenu;
  /** `YYYY-MM-DD`: this row is highlighted and earlier ones are dimmed. */
  today: string;
}

/**
 * The week's menu as published, one row per day. Today's row stands out;
 * on small screens each day becomes a card.
 */
export async function MenuWeekTable({ menu, today }: MenuWeekTableProps) {
  const [t, locale] = await Promise.all([getTranslations("menu"), getLocale()]);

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
            </tr>
          </thead>
          <tbody>
            {menu.days.map((day) => {
              const state = rowState(day, today);
              const { weekday, date } = dayParts(day.date, locale);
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
                      )}
                    >
                      <Dishes dishes={day[course]} />
                    </td>
                  ))}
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
                    <dd>
                      <Dishes dishes={day[course]} />
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ol>

      {menu.note ? <p className="text-muted-foreground text-sm">{menu.note}</p> : null}
    </div>
  );
}
