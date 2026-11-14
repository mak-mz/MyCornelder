import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { EventCard } from "@/modules/events/queries";

interface EventCalendarProps {
  /** First day of the month shown (UTC midnight). */
  month: Date;
  events: EventCard[];
  /** Today's date (UTC midnight) for highlighting. */
  today: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_VISIBLE_PER_DAY = 3;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Groups events by every day they span inside the grid. */
function groupByDay(
  events: EventCard[],
  gridStart: Date,
  gridEnd: Date,
): Map<string, EventCard[]> {
  const byDay = new Map<string, EventCard[]>();
  for (const event of events) {
    const first = startOfUtcDay(
      new Date(Math.max(event.startsAt.getTime(), gridStart.getTime())),
    );
    const last = new Date(Math.min(event.endsAt.getTime(), gridEnd.getTime()));
    for (
      let cursor = first;
      cursor <= last;
      cursor = new Date(cursor.getTime() + DAY_MS)
    ) {
      const key = dayKey(cursor);
      byDay.set(key, [...(byDay.get(key) ?? []), event]);
    }
  }
  return byDay;
}

/** Server-rendered month grid, Monday-first (pt-PT convention). */
export function EventCalendar({ month, events, today }: EventCalendarProps) {
  const locale = useLocale();
  const t = useTranslations("events.calendar");
  const tag = locale === "en" ? "en-GB" : "pt-PT";

  const firstWeekday = (month.getUTCDay() + 6) % 7; // 0 = Monday
  const daysInMonth = new Date(
    Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const gridStart = new Date(month.getTime() - firstWeekday * DAY_MS);
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const gridEnd = new Date(gridStart.getTime() + cellCount * DAY_MS);
  const byDay = groupByDay(events, gridStart, gridEnd);

  const weekdayFormatter = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    timeZone: "UTC",
  });
  const timeFormatter = new Intl.DateTimeFormat(tag, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Maputo",
  });
  const dayLabel = new Intl.DateTimeFormat(tag, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    weekdayFormatter.format(new Date(gridStart.getTime() + index * DAY_MS)),
  );

  return (
    <div className="border-border bg-surface overflow-hidden rounded-lg border">
      <div
        className="bg-surface-muted grid grid-cols-7 text-center text-xs font-semibold uppercase"
        aria-hidden="true"
      >
        {weekdays.map((label) => (
          <div key={label} className="py-2">
            {label}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7">
        {Array.from({ length: cellCount }, (_, index) => {
          const date = new Date(gridStart.getTime() + index * DAY_MS);
          const inMonth = date.getUTCMonth() === month.getUTCMonth();
          const isToday = date.getTime() === today.getTime();
          const dayEvents = byDay.get(dayKey(date)) ?? [];
          return (
            <li
              key={dayKey(date)}
              className={cn(
                "border-border min-h-24 border-t border-r p-1.5 text-xs [&:nth-child(7n)]:border-r-0",
                !inMonth && "bg-surface-muted/50 text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full",
                  isToday && "bg-accent text-accent-foreground font-bold",
                )}
                aria-label={dayLabel.format(date)}
              >
                {date.getUTCDate()}
              </span>
              <ul className="mt-1 space-y-0.5">
                {dayEvents.slice(0, MAX_VISIBLE_PER_DAY).map((event) => (
                  <li key={event.id}>
                    <Link
                      href={`/events/${event.slug}`}
                      className="bg-info-soft text-info block truncate rounded px-1 py-0.5 hover:underline"
                      title={event.title}
                    >
                      {!event.isAllDay && dayKey(event.startsAt) === dayKey(date)
                        ? `${timeFormatter.format(event.startsAt)} `
                        : ""}
                      {event.title}
                    </Link>
                  </li>
                ))}
                {dayEvents.length > MAX_VISIBLE_PER_DAY ? (
                  <li className="text-muted-foreground px-1">
                    {t("more", { count: dayEvents.length - MAX_VISIBLE_PER_DAY })}
                  </li>
                ) : null}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
