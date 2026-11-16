import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { maputoToday } from "@/modules/dashboard/queries";
import type { PulseSidebarData } from "@/modules/pulse/queries";

const TIME_ZONE = "Africa/Maputo";

interface BlockProps {
  title: string;
  href?: string;
  seeAll: string;
  empty: string;
  isEmpty: boolean;
  children: ReactNode;
}

function Block({ title, href, seeAll, empty, isEmpty, children }: BlockProps) {
  return (
    <section className="border-border bg-surface rounded-lg border p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {href ? (
          <Link
            href={href}
            className="text-muted-foreground hover:text-foreground text-xs"
          >
            {seeAll}
          </Link>
        ) : null}
      </div>
      {isEmpty ? <p className="text-muted-foreground text-sm">{empty}</p> : children}
    </section>
  );
}

/** Right-hand column of CdM Pulse: announcements, events, people, communities. */
export async function PulseSidebar({ data }: { data: PulseSidebarData }) {
  const [t, tc, format] = await Promise.all([
    getTranslations("pulse.sidebar"),
    getTranslations("pulse.communities"),
    getFormatter(),
  ]);
  const today = maputoToday(new Date()).getTime();
  const common = { seeAll: t("seeAll"), empty: t("none") };

  return (
    <aside aria-label={t("label")} className="space-y-4">
      <Block
        {...common}
        title={t("announcements")}
        href="/news"
        isEmpty={data.announcements.length === 0}
      >
        <ul className="space-y-2">
          {data.announcements.map((article) => (
            <li key={article.id}>
              <Link
                href={`/news/${article.slug}`}
                className="hover:text-primary line-clamp-2 text-sm font-medium"
              >
                {article.title}
              </Link>
            </li>
          ))}
        </ul>
      </Block>

      <Block
        {...common}
        title={t("events")}
        href="/events"
        isEmpty={data.events.length === 0}
      >
        <ul className="space-y-3">
          {data.events.map((event) => (
            <li key={event.id} className="flex gap-3">
              <time
                dateTime={event.startsAt.toISOString()}
                className="border-border text-primary flex w-11 shrink-0 flex-col items-center rounded-md border py-1 text-center leading-none"
              >
                <span className="text-base font-semibold">
                  {format.dateTime(event.startsAt, {
                    day: "numeric",
                    timeZone: TIME_ZONE,
                  })}
                </span>
                <span className="text-muted-foreground text-[0.65rem] uppercase">
                  {format.dateTime(event.startsAt, {
                    month: "short",
                    timeZone: TIME_ZONE,
                  })}
                </span>
              </time>
              <div className="min-w-0">
                <Link
                  href={`/events/${event.slug}`}
                  className="hover:text-primary line-clamp-2 text-sm font-medium"
                >
                  {event.title}
                </Link>
                <p className="text-muted-foreground truncate text-xs">
                  {format.dateTime(event.startsAt, {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: TIME_ZONE,
                  })}
                  {event.locationText ? ` · ${event.locationText}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Block>

      <Block {...common} title={t("birthdays")} isEmpty={data.birthdays.length === 0}>
        <ul className="space-y-2">
          {data.birthdays.map((person) => (
            <li key={person.userId} className="flex items-center gap-3">
              <Avatar name={person.displayName} src={person.photoUrl} size="sm" />
              <div className="min-w-0">
                <Link
                  href={`/directory/${person.userId}`}
                  className="hover:text-primary block truncate text-sm font-medium"
                >
                  {person.displayName}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {person.date.getTime() === today
                    ? t("today")
                    : format.dateTime(person.date, {
                        day: "numeric",
                        month: "long",
                        timeZone: "UTC",
                      })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Block>

      <Block
        {...common}
        title={t("recognised")}
        href="/recognition"
        isEmpty={data.recognised.length === 0}
      >
        <ul className="space-y-2">
          {data.recognised.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <Avatar name={item.displayName} src={item.photoUrl} size="sm" />
              <div className="min-w-0">
                <Link
                  href={`/directory/${item.userId}`}
                  className="hover:text-primary block truncate text-sm font-medium"
                >
                  {item.displayName}
                </Link>
                <p className="text-muted-foreground truncate text-xs">{item.title}</p>
              </div>
            </li>
          ))}
        </ul>
      </Block>

      <Block
        {...common}
        title={t("communities")}
        href="/pulse/communities"
        isEmpty={data.communities.length === 0}
      >
        <ul className="space-y-2">
          {data.communities.map((group) => (
            <li key={group.id} className="flex items-baseline justify-between gap-2">
              <Link
                href={`/pulse/communities/${group.slug}`}
                className="hover:text-primary truncate text-sm font-medium"
              >
                {group.name}
              </Link>
              <span className="text-muted-foreground shrink-0 text-xs">
                {tc("members", { count: group.memberCount })}
              </span>
            </li>
          ))}
        </ul>
      </Block>
    </aside>
  );
}
