import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { AdjustEntry } from "@/components/play/adjust-entry";
import { PlayIcon } from "@/components/play/play-icon";
import { ProgressBar } from "@/components/play/progress-bar";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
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
import { awardBonusAction, grantBadgeAction } from "@/modules/play/admin-actions";
import {
  getEmployeeBadges,
  getEmployeeHeader,
  listAllTransactions,
} from "@/modules/play/admin-queries";
import { listOwnParticipations } from "@/modules/play/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface PageProps {
  params: Promise<{ userId: string }>;
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { userId } = await params;
  await requirePermission("play:manage");
  const header = await getEmployeeHeader(userId);
  return { title: header?.displayName };
}

const STATUS_VARIANT = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
} as const;

export default async function PlayEmployeePage({ params, searchParams }: PageProps) {
  const admin = await requirePermission("play:manage");
  const [{ userId }, query] = await Promise.all([params, searchParams]);
  const [t, locale, header, badges, participations, transactions] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    getEmployeeHeader(userId),
    getEmployeeBadges(userId),
    listOwnParticipations(userId),
    listAllTransactions({ userId }, parsePageRequest(query, 15)),
  ]);
  if (!header) notFound();
  // Nobody changes their own XP or badges, administrators included.
  const isSelf = admin.id === userId;
  const errorKey = typeof query.error === "string" ? `errors.${query.error}` : null;

  return (
    <div className="space-y-5">
      {query.notice === "badge" ? (
        <Alert variant="success">{t("admin.notices.badge")}</Alert>
      ) : null}
      {errorKey ? (
        <Alert variant="danger">
          {t.has(errorKey) ? t(errorKey) : t("errors.generic")}
        </Alert>
      ) : null}
      <Link
        href="/play/admin/employees"
        className="text-muted-foreground hover:text-foreground text-sm"
      >
        ← {t("admin.employees.back")}
      </Link>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center">
          <Avatar name={header.displayName} src={header.photoUrl} size="lg" />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-lg font-semibold">{header.displayName}</h2>
            <p className="text-muted-foreground text-sm">{header.department ?? "—"}</p>
            <p className="text-primary inline-flex items-center gap-1.5 text-sm font-medium">
              <PlayIcon name={header.level.current.icon} className="size-4" />
              {header.level.current.name} · {header.totalXp} XP
            </p>
          </div>
          <div className="w-full sm:w-64">
            <ProgressBar
              value={header.level.percent}
              label={t("overview.progressLabel")}
              tone="accent"
            />
            <p className="text-muted-foreground mt-1 text-xs">
              {header.showOnLeaderboard
                ? t("admin.employees.visible")
                : t("admin.employees.hidden")}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.employees.bonus")}</CardTitle>
          </CardHeader>
          <CardContent>
            {isSelf ? (
              <p className="text-muted-foreground text-sm">{t("errors.own_xp")}</p>
            ) : (
              <PlayActionForm
                action={awardBonusAction}
                submitLabel={t("admin.employees.award")}
                successMessage={t("admin.employees.awarded")}
              >
                <input type="hidden" name="userId" value={userId} />
                <FormField
                  id="bonus-points"
                  label={t("fields.points")}
                  hint={t("admin.employees.bonusHint")}
                  required
                >
                  <Input
                    id="bonus-points"
                    name="points"
                    type="number"
                    min={1}
                    max={1000}
                    required
                  />
                </FormField>
                <FormField id="bonus-reason" label={t("fields.reason")} required>
                  <Input
                    id="bonus-reason"
                    name="reason"
                    minLength={5}
                    maxLength={300}
                    required
                  />
                </FormField>
              </PlayActionForm>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {t("admin.employees.badges", { count: badges.earned.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {badges.earned.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                {t("admin.employees.noBadges")}
              </p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {badges.earned.map((row) => (
                  <li key={row.badge.id} className="flex items-center gap-2">
                    <PlayIcon name={row.badge.icon} className="text-primary size-4" />
                    <span className="flex-1">{row.badge.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(row.awardedAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!isSelf && badges.grantable.length > 0 ? (
              <form action={grantBadgeAction} className="flex gap-2">
                <input type="hidden" name="userId" value={userId} />
                <Select
                  name="badgeId"
                  aria-label={t("admin.employees.grant")}
                  className="min-w-0 flex-1"
                >
                  {badges.grantable.map((badge) => (
                    <option key={badge.id} value={badge.id}>
                      {badge.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" variant="secondary">
                  {t("admin.employees.grant")}
                </Button>
              </form>
            ) : null}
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
                {participations.slice(0, 10).map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <span className="truncate">{row.challenge.title}</span>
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

      <section aria-labelledby="employee-xp" className="space-y-3">
        <h2 id="employee-xp" className="text-lg font-semibold">
          {t("progress.history")}
        </h2>
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t("progress.columns.date")}</TableHeaderCell>
              <TableHeaderCell>{t("progress.columns.description")}</TableHeaderCell>
              <TableHeaderCell className="hidden md:table-cell">
                {t("admin.points.columns.by")}
              </TableHeaderCell>
              <TableHeaderCell className="text-right">
                {t("progress.columns.points")}
              </TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {transactions.items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {formatDateTime(entry.createdAt, locale)}
                </TableCell>
                <TableCell>
                  <span className="block">{entry.challenge ?? entry.description}</span>
                  <span className="text-muted-foreground block text-xs">
                    {t(`source.${entry.source}`)}
                    {entry.challenge && entry.source !== "CHALLENGE"
                      ? ` · ${entry.description}`
                      : ""}
                  </span>
                  {!isSelf ? (
                    <AdjustEntry entryId={entry.id} points={entry.points} />
                  ) : null}
                </TableCell>
                <TableCell className="text-muted-foreground hidden md:table-cell">
                  {entry.awardedBy ?? t("admin.points.automatic")}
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
        {transactions.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("overview.noXp")}</p>
        ) : null}
        <Pagination meta={transactions.meta} searchParams={query} />
      </section>
    </div>
  );
}
