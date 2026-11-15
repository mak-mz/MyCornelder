import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { ProgressBar } from "@/components/play/progress-bar";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  getProfileSummary,
  listLevels,
  listOwnParticipations,
  listXpEntries,
} from "@/modules/play/queries";
import { PrivacyToggle } from "./privacy-toggle";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("progress") };
}

const STATUS_VARIANT = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
} as const;

export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("play:view");
  const params = await searchParams;
  const [t, locale, summary, levels, entries, participations] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    getProfileSummary(user.id),
    listLevels(),
    listXpEntries(user.id, parsePageRequest(params, 15)),
    listOwnParticipations(user.id),
  ]);
  if (!summary) return null;

  return (
    <div className="space-y-6">
      {params.notice === "privacy" ? (
        <Alert variant="success">{t("progress.privacySaved")}</Alert>
      ) : null}
      {params.error ? <Alert variant="danger">{t("errors.generic")}</Alert> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{t("progress.levels")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm">
                {t("progress.current", {
                  name: summary.level.current.name,
                  xp: summary.totalXp,
                })}
              </p>
              <ProgressBar
                value={summary.level.percent}
                label={t("overview.progressLabel")}
                tone="accent"
              />
            </div>
            <ol className="space-y-2">
              {levels.map((level) => {
                const reached = summary.totalXp >= level.minimumXp;
                const current = level.displayOrder === summary.level.current.displayOrder;
                return (
                  <li
                    key={level.id}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md border p-2.5 text-sm",
                      current ? "border-primary bg-info-soft" : "border-border",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-8 shrink-0 items-center justify-center rounded-full",
                        reached
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface-muted text-muted-foreground",
                      )}
                    >
                      <PlayIcon name={level.icon} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">
                        {level.displayOrder}. {level.name}
                      </span>
                      {level.description ? (
                        <span className="text-muted-foreground block truncate text-xs">
                          {level.description}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground shrink-0 tabular-nums">
                      {level.minimumXp} XP
                    </span>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("progress.privacy")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                {summary.showOnLeaderboard ? t("progress.visible") : t("progress.hidden")}
              </p>
              <PrivacyToggle visible={summary.showOnLeaderboard} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("progress.participations")}</CardTitle>
            </CardHeader>
            <CardContent>
              {participations.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {t("progress.noParticipations")}
                </p>
              ) : (
                <ul className="divide-border divide-y text-sm">
                  {participations.map((row) => (
                    <li
                      key={row.id}
                      className="flex items-start justify-between gap-3 py-2"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/play/challenges/${row.challenge.slug}`}
                          className="hover:text-primary block truncate"
                        >
                          {row.challenge.title}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          {formatDate(row.validatedAt ?? row.createdAt, locale)}
                          {row.reviewNote ? ` · ${row.reviewNote}` : ""}
                        </p>
                      </div>
                      <Badge variant={STATUS_VARIANT[row.status]}>
                        {t(`participation.${row.status}`)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <section aria-labelledby="xp-history" className="space-y-3">
        <h2 id="xp-history" className="text-lg font-semibold">
          {t("progress.history")}
        </h2>
        {entries.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("overview.noXp")}</p>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t("progress.columns.date")}</TableHeaderCell>
                <TableHeaderCell>{t("progress.columns.description")}</TableHeaderCell>
                <TableHeaderCell className="hidden sm:table-cell">
                  {t("progress.columns.source")}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t("progress.columns.points")}
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {entries.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {formatDateTime(entry.createdAt, locale)}
                  </TableCell>
                  <TableCell>
                    <span className="block">
                      {entry.challenge?.title ?? entry.description}
                    </span>
                    {entry.awardedBy && entry.source !== "CHALLENGE" ? (
                      <span className="text-muted-foreground block text-xs">
                        {t("progress.by", { name: entry.awardedBy })}
                      </span>
                    ) : null}
                    {entry.source === "ADJUSTMENT" && entry.challenge ? (
                      <span className="text-muted-foreground block text-xs">
                        {entry.description}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {t(`source.${entry.source}`)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-semibold tabular-nums",
                      entry.points > 0 ? "text-success" : "text-danger",
                    )}
                  >
                    {entry.points > 0 ? `+${entry.points}` : entry.points}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Pagination meta={entries.meta} searchParams={params} />
      </section>
    </div>
  );
}
