import { ArrowRight, PhoneCall } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RosterView } from "@/modules/oncall/queries";
import { type RosterHighlights, formatWeekRange } from "@/modules/oncall/week";

/**
 * The weekly on-call table, given pride of place on the home page. Shows this
 * week's table and, from the Friday it is sent, next week's too.
 */
export async function OnCallBanner({
  highlights,
}: {
  highlights: RosterHighlights<RosterView>;
}) {
  const { current, upcoming } = highlights;
  if (!current && !upcoming) return null;
  const [t, locale] = await Promise.all([getTranslations("onCall"), getLocale()]);
  const rows = [
    current ? { roster: current, label: t("thisWeek") } : null,
    upcoming ? { roster: upcoming, label: t("nextWeek") } : null,
  ].filter((row) => row !== null);

  return (
    <section
      aria-labelledby="on-call-heading"
      className="border-accent/40 bg-accent/5 flex flex-col gap-4 rounded-xl border-2 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <span className="bg-accent inline-flex size-11 shrink-0 items-center justify-center rounded-full text-white">
        <PhoneCall className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="on-call-heading" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <ul className="mt-1 flex flex-col gap-1 text-sm sm:flex-row sm:gap-6">
          {rows.map(({ roster, label }) => (
            <li key={roster.id} className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">{label}:</span>
              <span className="font-medium">
                {formatWeekRange(roster.weekStart, roster.weekEnd, locale)}
              </span>
              {roster.isFresh ? <Badge variant="warning">{t("new")}</Badge> : null}
            </li>
          ))}
        </ul>
      </div>
      <Link
        href="/on-call"
        className={cn(buttonVariants({ variant: "accent" }), "shrink-0")}
      >
        {t("view")}
        <ArrowRight aria-hidden="true" />
      </Link>
    </section>
  );
}
