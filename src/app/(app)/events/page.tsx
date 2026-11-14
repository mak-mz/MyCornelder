import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  List,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { EventCalendar } from "@/components/events/event-calendar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { canAccessEventManagement } from "@/modules/events/access";
import { listEvents, listEventsInRange } from "@/modules/events/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface EventsPageProps {
  searchParams: Promise<SearchParams>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("events") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

function parseMonth(value: string | undefined, now: Date): Date {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  if (match) return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function monthParam(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function EventsPage({ searchParams }: EventsPageProps) {
  const user = await requirePermission("events:view");
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("events"), getLocale()]);
  const tag = locale === "en" ? "en-GB" : "pt-PT";
  const view = single(params.view) === "calendar" ? "calendar" : "list";
  const includePast = single(params.past) === "1";
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  const toggle = (
    <div className="flex flex-wrap gap-2">
      <Link
        href="/events"
        className={buttonVariants({
          variant: view === "list" ? "primary" : "secondary",
          size: "sm",
        })}
        aria-current={view === "list" ? "page" : undefined}
      >
        <List aria-hidden="true" />
        {t("viewList")}
      </Link>
      <Link
        href="/events?view=calendar"
        className={buttonVariants({
          variant: view === "calendar" ? "primary" : "secondary",
          size: "sm",
        })}
        aria-current={view === "calendar" ? "page" : undefined}
      >
        <CalendarDays aria-hidden="true" />
        {t("viewCalendar")}
      </Link>
      {canAccessEventManagement(user.principal) ? (
        <Link
          href="/events/manage"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <CalendarPlus aria-hidden="true" />
          {t("manage")}
        </Link>
      ) : null}
    </div>
  );

  if (view === "calendar") {
    const month = parseMonth(single(params.month), now);
    const monthEnd = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0, 23, 59, 59),
    );
    const events = await listEventsInRange(
      user.principal,
      new Date(month.getTime() - 7 * DAY_MS),
      new Date(monthEnd.getTime() + 7 * DAY_MS),
    );
    const previous = new Date(
      Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1),
    );
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    const monthLabel = new Intl.DateTimeFormat(tag, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(month);

    return (
      <div className="space-y-6">
        <PageHeader title={t("title")} description={t("description")} actions={toggle} />
        <div className="flex items-center justify-between">
          <Link
            href={`/events?view=calendar&month=${monthParam(previous)}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            aria-label={t("calendar.previous")}
          >
            <ChevronLeft aria-hidden="true" />
          </Link>
          <h2 className="text-lg font-semibold first-letter:uppercase">{monthLabel}</h2>
          <Link
            href={`/events?view=calendar&month=${monthParam(next)}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            aria-label={t("calendar.next")}
          >
            <ChevronRight aria-hidden="true" />
          </Link>
        </div>
        <EventCalendar month={month} events={events} today={today} />
      </div>
    );
  }

  const result = await listEvents(
    user.principal,
    { includePast },
    parsePageRequest(params),
  );
  const monthShort = new Intl.DateTimeFormat(tag, {
    month: "short",
    timeZone: "Africa/Maputo",
  });
  const dayOfMonth = new Intl.DateTimeFormat(tag, {
    day: "numeric",
    timeZone: "Africa/Maputo",
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} actions={toggle} />

      <div className="flex gap-2 text-sm">
        <Link
          href="/events"
          className={cn(
            "rounded-md px-3 py-1.5",
            !includePast ? "bg-surface-muted font-medium" : "hover:bg-surface-muted",
          )}
        >
          {t("upcoming")}
        </Link>
        <Link
          href="/events?past=1"
          className={cn(
            "rounded-md px-3 py-1.5",
            includePast ? "bg-surface-muted font-medium" : "hover:bg-surface-muted",
          )}
        >
          {t("past")}
        </Link>
      </div>

      {result.items.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("empty")} description={t("emptyHint")} />
      ) : (
        <ul className="space-y-3">
          {result.items.map((event) => (
            <li
              key={event.id}
              className="border-border bg-surface hover:border-accent/50 flex gap-4 rounded-lg border p-4 shadow-xs transition-colors"
            >
              <div className="bg-info-soft text-info flex w-16 shrink-0 flex-col items-center justify-center rounded-md py-2">
                <span className="text-2xl leading-none font-bold">
                  {dayOfMonth.format(event.startsAt)}
                </span>
                <span className="text-[11px] uppercase">
                  {monthShort.format(event.startsAt)}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="info">{t(`kinds.${event.kind}`)}</Badge>
                  {event.department ? <Badge>{event.department.name}</Badge> : null}
                </div>
                <h3 className="mt-1 text-lg font-semibold">
                  <Link href={`/events/${event.slug}`} className="hover:underline">
                    {event.title}
                  </Link>
                </h3>
                <p className="text-muted-foreground text-sm">
                  {event.isAllDay
                    ? formatDate(event.startsAt, locale)
                    : formatDateTime(event.startsAt, locale)}
                  {event.locationText
                    ? ` · ${event.locationText}`
                    : event.location
                      ? ` · ${event.location.name}`
                      : ""}
                </p>
                {event.rsvpEnabled ? (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {t("goingCount", { count: event._count.rsvps })}
                    {event.capacity
                      ? ` · ${t("capacity", { count: event.capacity })}`
                      : ""}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
