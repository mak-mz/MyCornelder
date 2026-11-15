import { PhoneCall, Siren } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { EmergencyContacts } from "@/components/on-call/emergency-contacts";
import { RosterMedia } from "@/components/on-call/roster-media";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { cn } from "@/lib/utils";
import { maputoToday } from "@/modules/dashboard/queries";
import {
  type RosterView,
  getEmergencyContacts,
  listRosters,
} from "@/modules/oncall/queries";
import { formatWeekRange, rosterHighlights } from "@/modules/oncall/week";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onCall");
  return { title: t("title") };
}

interface Shown {
  roster: RosterView;
  label: string;
}

/** Which tables to show: the one asked for, else this week's and next week's. */
function pickShown(
  rosters: readonly RosterView[],
  requestedId: string | undefined,
  labels: { thisWeek: string; nextWeek: string; week: (range: string) => string },
  locale: string,
): Shown[] {
  const requested = rosters.find((roster) => roster.id === requestedId);
  if (requested) {
    const range = formatWeekRange(requested.weekStart, requested.weekEnd, locale);
    return [{ roster: requested, label: labels.week(range) }];
  }
  const { current, upcoming } = rosterHighlights(rosters, maputoToday(new Date()));
  return [
    upcoming ? { roster: upcoming, label: labels.nextWeek } : null,
    current ? { roster: current, label: labels.thisWeek } : null,
  ].filter((entry) => entry !== null);
}

export default async function OnCallPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await requireUser();
  const { id } = await searchParams;
  const [t, locale, rosters, contacts] = await Promise.all([
    getTranslations("onCall"),
    getLocale(),
    listRosters(),
    getEmergencyContacts(),
  ]);
  const shown = pickShown(
    rosters,
    id,
    {
      thisWeek: t("thisWeek"),
      nextWeek: t("nextWeek"),
      week: (range) => t("week", { week: range }),
    },
    locale,
  );
  const shownIds = new Set(shown.map(({ roster }) => roster.id));

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {/* The table read from the PDF needs ~900px: the side cards go below it until 2xl. */}
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-8">
          {shown.length === 0 ? (
            <EmptyState icon={PhoneCall} title={t("none")} description={t("noneHint")} />
          ) : (
            shown.map(({ roster, label }) => {
              const range = formatWeekRange(roster.weekStart, roster.weekEnd, locale);
              return (
                <section key={roster.id} aria-label={label} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold">{label}</h2>
                    <span className="text-muted-foreground text-sm">{range}</span>
                    {roster.isFresh ? <Badge variant="warning">{t("new")}</Badge> : null}
                  </div>
                  {roster.notes ? (
                    <p className="text-muted-foreground text-sm">{roster.notes}</p>
                  ) : null}
                  <RosterMedia
                    kind={roster.kind}
                    url={roster.url}
                    alt={t("tableAlt", { week: range })}
                    table={roster.table}
                  />
                </section>
              );
            })
          )}
        </div>
        <aside className="grid content-start gap-6 md:grid-cols-2 2xl:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Siren className="text-danger size-4" aria-hidden="true" />
                {t("emergency")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EmergencyContacts contacts={contacts} />
            </CardContent>
          </Card>
          {rosters.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("previous")}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {rosters.map((roster) => (
                    <li key={roster.id}>
                      <Link
                        href={`/on-call?id=${roster.id}`}
                        aria-current={shownIds.has(roster.id) ? "page" : undefined}
                        className={cn(
                          "hover:bg-surface-muted -mx-2 block rounded-md px-2 py-1.5",
                          shownIds.has(roster.id) && "text-primary font-semibold",
                        )}
                      >
                        {formatWeekRange(roster.weekStart, roster.weekEnd, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
