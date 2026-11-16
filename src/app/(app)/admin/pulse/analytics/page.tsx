import { Download } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/principal";
import {
  MIN_DEPARTMENT_SIZE,
  getPulseAnalytics,
} from "@/modules/pulse/analytics-queries";
import { parseAnalyticsRange } from "@/modules/pulse/analytics-range";

interface AnalyticsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulseAdmin.tabs");
  return { title: t("analytics") };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border-border bg-surface rounded-lg border p-4">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
      {hint ? <dd className="text-muted-foreground mt-0.5 text-xs">{hint}</dd> : null}
    </div>
  );
}

/** Engagement indicators for a date range, with a CSV export. */
export default async function PulseAnalyticsPage({ searchParams }: AnalyticsPageProps) {
  await requirePermission("pulse:analytics");
  const params = await searchParams;
  const range = parseAnalyticsRange(
    { from: single(params.from), to: single(params.to) },
    new Date(),
  );
  const [t, data] = await Promise.all([
    getTranslations("pulseAdmin.analytics"),
    getPulseAnalytics(range),
  ]);
  const number = (value: number) => value.toLocaleString("pt-PT");

  return (
    <div className="space-y-6">
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground text-xs">{t("from")}</span>
          <Input type="date" name="from" defaultValue={range.from} className="w-40" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground text-xs">{t("to")}</span>
          <Input type="date" name="to" defaultValue={range.to} className="w-40" />
        </label>
        <Button type="submit" variant="secondary">
          {t("apply")}
        </Button>
        <Link
          href={`/admin/pulse/analytics/export?from=${range.from}&to=${range.to}`}
          className={buttonVariants({ variant: "ghost" })}
          prefetch={false}
        >
          <Download aria-hidden="true" />
          {t("export")}
        </Link>
      </form>
      <p className="text-muted-foreground text-xs">
        {t("period", { from: range.from, to: range.to, days: range.days })}
      </p>

      <section aria-labelledby="people-title" className="space-y-2">
        <h2 id="people-title" className="font-semibold">
          {t("groups.people")}
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("employees")} value={number(data.employees)} />
          <Stat
            label={t("activeUsers")}
            value={number(data.activeUsers)}
            hint={t("activeUsersHint")}
          />
          <Stat
            label={t("participants")}
            value={number(data.participants)}
            hint={t("participantsHint")}
          />
          <Stat label={t("participationRate")} value={`${data.participationRate}%`} />
        </dl>
      </section>

      <section aria-labelledby="content-title" className="space-y-2">
        <h2 id="content-title" className="font-semibold">
          {t("groups.content")}
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("posts")} value={number(data.posts)} />
          <Stat label={t("comments")} value={number(data.comments)} />
          <Stat label={t("reactions")} value={number(data.reactions)} />
          <Stat label={t("recognitions")} value={number(data.recognitions)} />
        </dl>
      </section>

      <section aria-labelledby="engagement-title" className="space-y-2">
        <h2 id="engagement-title" className="font-semibold">
          {t("groups.engagement")}
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label={t("events")} value={number(data.events)} />
          <Stat label={t("eventRsvps")} value={number(data.eventRsvps)} />
          <Stat label={t("attendances")} value={number(data.attendances)} />
          <Stat label={t("ideasSubmitted")} value={number(data.ideasSubmitted)} />
          <Stat label={t("ideasCompleted")} value={number(data.ideasCompleted)} />
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("topCommunities")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topCommunities.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noData")}</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-muted-foreground text-left text-xs">
                  <tr>
                    <th className="pb-2 font-normal">{t("community")}</th>
                    <th className="pb-2 text-right font-normal">{t("posts")}</th>
                    <th className="pb-2 text-right font-normal">{t("comments")}</th>
                  </tr>
                </thead>
                <tbody className="divide-border divide-y">
                  {data.topCommunities.map((row) => (
                    <tr key={row.slug}>
                      <td className="py-1.5">
                        <Link
                          href={`/pulse/communities/${row.slug}`}
                          className="hover:underline"
                        >
                          {row.name}
                        </Link>
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{row.posts}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.comments}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("departments")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.departments.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noData")}</p>
            ) : (
              <ul className="space-y-2.5">
                {data.departments.map((row) => (
                  <li key={row.name} className="space-y-1 text-sm">
                    <div className="flex justify-between gap-3">
                      <span>{row.name}</span>
                      <span className="tabular-nums">{row.rate}%</span>
                    </div>
                    <div
                      className="bg-surface-muted h-1.5 overflow-hidden rounded-full"
                      aria-hidden="true"
                    >
                      <div
                        className="bg-primary h-full"
                        style={{ width: `${row.rate}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-muted-foreground text-xs">
              {t("departmentsHint", { min: MIN_DEPARTMENT_SIZE })}
            </p>
          </CardContent>
        </Card>
      </div>

      <p className="text-muted-foreground border-border border-t pt-4 text-xs">
        {t("disclaimer")}
      </p>
    </div>
  );
}
