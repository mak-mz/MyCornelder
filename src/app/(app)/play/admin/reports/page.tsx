import { Download, Minus, Plus, Sigma } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { StatTile } from "@/components/play/stat-tile";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/principal";
import { cn } from "@/lib/utils";
import {
  RANKING_PERIODS,
  type RankingPeriod,
  isRankingPeriod,
} from "@/modules/play/ranking";
import { buildReport } from "@/modules/play/reports";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminReports") };
}

const chip = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-surface text-foreground hover:bg-surface-muted",
  );

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  await requirePermission("play:manage");
  const { period: rawPeriod } = await searchParams;
  const period: RankingPeriod = isRankingPeriod(rawPeriod) ? rawPeriod : "year";
  const [t, report] = await Promise.all([getTranslations("play"), buildReport(period)]);
  const c = (key: string) => t(`admin.reports.columns.${key}`);
  const noData = (
    <p className="text-muted-foreground mt-2 text-sm">{t("admin.dashboard.noData")}</p>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label={t("leaderboard.periodLabel")}>
          <ul className="flex flex-wrap gap-2">
            {RANKING_PERIODS.map((item) => (
              <li key={item}>
                <Link
                  href={`/play/admin/reports?period=${item}`}
                  aria-current={item === period ? "page" : undefined}
                  className={chip(item === period)}
                >
                  {t(`leaderboard.periods.${item}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <a
          href={`/play/admin/reports/export?period=${period}`}
          className={buttonVariants({ variant: "secondary" })}
        >
          <Download aria-hidden="true" />
          {t("admin.reports.export")}
        </a>
      </div>

      <section
        aria-label={t("admin.reports.totals")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile icon={Plus} label={c("awarded")} value={report.totals.awarded} />
        <StatTile
          icon={Minus}
          label={c("adjustments")}
          value={report.totals.adjustments}
        />
        <StatTile icon={Sigma} label={c("net")} value={report.totals.net} />
        <StatTile icon={Sigma} label={c("entries")} value={report.totals.entries} />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.reports.departments")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{c("department")}</TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {c("participants")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {c("completions")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">{c("xp")}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {report.departments.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell>{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.participants}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.completions}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.xp}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {report.departments.length === 0 ? noData : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.reports.challenges")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{c("challenge")}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{c("engaged")}</TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {c("completed")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">{c("rate")}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {report.challenges.map((row) => (
                  <TableRow key={row.title}>
                    <TableCell>
                      {row.title}
                      <span className="text-muted-foreground block text-xs">
                        {row.category}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.engaged}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.completed}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.rate}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {report.challenges.length === 0 ? noData : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.reports.categories")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-border divide-y text-sm">
              {report.categories.map((row) => (
                <li key={row.name} className="flex justify-between py-2">
                  <span>{row.name}</span>
                  <span className="tabular-nums">{row.completions}</span>
                </li>
              ))}
            </ul>
            {report.categories.length === 0 ? noData : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.reports.months")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{c("month")}</TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {c("activeEmployees")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {c("completions")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">{c("xp")}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {report.months.map((row) => (
                  <TableRow key={row.month}>
                    <TableCell className="tabular-nums">{row.month}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.activeEmployees}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.completions}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.xp}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <p className="text-muted-foreground text-xs">{t("admin.reports.privacy")}</p>
    </div>
  );
}
