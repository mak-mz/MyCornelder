import { EyeOff, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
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
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { can } from "@/modules/authorization/policy";
import { departmentLeaderboard, individualLeaderboard } from "@/modules/play/queries";
import {
  RANKING_PERIODS,
  type RankingPeriod,
  isRankingPeriod,
} from "@/modules/play/ranking";
import { getPlaySettings } from "@/modules/play/settings";

type SearchParams = Record<string, string | string[] | undefined>;
type View = "individual" | "departments";
const single = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("leaderboard") };
}

const chip = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-surface text-foreground hover:bg-surface-muted",
  );

function href(view: View, period: RankingPeriod): string {
  const params = new URLSearchParams();
  if (view !== "individual") params.set("view", view);
  if (period !== "month") params.set("period", period);
  const query = params.toString();
  return query ? `/play/leaderboard?${query}` : "/play/leaderboard";
}

function pickView(
  requested: View,
  individual: boolean,
  departments: boolean,
): View | null {
  if (requested === "departments" && departments) return "departments";
  if (individual) return "individual";
  return departments ? "departments" : null;
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("play:view");
  const params = await searchParams;
  const rawPeriod = single(params.period);
  const period: RankingPeriod = isRankingPeriod(rawPeriod) ? rawPeriod : "month";
  const [t, settings] = await Promise.all([
    getTranslations("play.leaderboard"),
    getPlaySettings(),
  ]);
  // Administrators always see both rankings, to check them before opening them.
  const isManager = can(user.principal, "play:manage");
  const showIndividual = settings.individualLeaderboard || isManager;
  const showDepartments = settings.departmentLeaderboard || isManager;
  const view = pickView(
    single(params.view) === "departments" ? "departments" : "individual",
    showIndividual,
    showDepartments,
  );

  if (!view) {
    return (
      <EmptyState icon={EyeOff} title={t("hiddenTitle")} description={t("hiddenHint")} />
    );
  }

  const [individual, departments] = await Promise.all([
    view === "individual"
      ? individualLeaderboard(user.id, period, parsePageRequest(params, 20))
      : Promise.resolve(null),
    view === "departments" ? departmentLeaderboard(period) : Promise.resolve(null),
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label={t("viewLabel")}>
          <ul className="flex flex-wrap gap-2">
            {showIndividual ? (
              <li>
                <Link
                  href={href("individual", period)}
                  aria-current={view === "individual" ? "page" : undefined}
                  className={chip(view === "individual")}
                >
                  {t("individual")}
                </Link>
              </li>
            ) : null}
            {showDepartments ? (
              <li>
                <Link
                  href={href("departments", period)}
                  aria-current={view === "departments" ? "page" : undefined}
                  className={chip(view === "departments")}
                >
                  {t("departments")}
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
        <nav aria-label={t("periodLabel")}>
          <ul className="flex flex-wrap gap-2">
            {RANKING_PERIODS.map((item) => (
              <li key={item}>
                <Link
                  href={href(view, item)}
                  aria-current={item === period ? "page" : undefined}
                  className={chip(item === period)}
                >
                  {t(`periods.${item}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {isManager &&
      (!settings.individualLeaderboard || !settings.departmentLeaderboard) ? (
        <Alert variant="info">{t("managerPreview")}</Alert>
      ) : null}

      {individual ? (
        <>
          {individual.self ? (
            <p className="text-sm">
              {t("yourPosition", {
                position: individual.self.position,
                xp: individual.self.xp,
              })}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">{t("notRanked")}</p>
          )}
          {individual.page.items.length === 0 ? (
            <EmptyState icon={Trophy} title={t("empty")} description={t("emptyHint")} />
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell className="w-16">
                    {t("columns.position")}
                  </TableHeaderCell>
                  <TableHeaderCell>{t("columns.employee")}</TableHeaderCell>
                  <TableHeaderCell className="hidden sm:table-cell">
                    {t("columns.department")}
                  </TableHeaderCell>
                  <TableHeaderCell className="text-right">
                    {t("columns.xp")}
                  </TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {individual.page.items.map((row) => (
                  <TableRow
                    key={row.userId}
                    className={row.isSelf ? "bg-info-soft" : undefined}
                  >
                    <TableCell className="font-semibold tabular-nums">
                      {row.position}.º
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-3">
                        <Avatar name={row.displayName} src={row.photoUrl} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {row.displayName}
                            {row.isSelf ? (
                              <span className="text-muted-foreground font-normal">
                                {" "}
                                · {t("you")}
                              </span>
                            ) : null}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs sm:hidden">
                            {row.department ?? ""}
                          </span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden sm:table-cell">
                      {row.department ?? "—"}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {row.xp}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination meta={individual.page.meta} searchParams={params} />
          <p className="text-muted-foreground text-xs">{t("privacyNote")}</p>
        </>
      ) : null}

      {departments && departments.length === 0 ? (
        <EmptyState icon={Trophy} title={t("empty")} description={t("emptyHint")} />
      ) : null}
      {departments && departments.length > 0 ? (
        <>
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell className="w-16">
                  {t("columns.position")}
                </TableHeaderCell>
                <TableHeaderCell>{t("columns.department")}</TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t("columns.xp")}
                </TableHeaderCell>
                <TableHeaderCell className="hidden text-right sm:table-cell">
                  {t("columns.participants")}
                </TableHeaderCell>
                <TableHeaderCell className="text-right">
                  {t("columns.rate")}
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {departments.map((row) => (
                <TableRow key={row.departmentId}>
                  <TableCell className="font-semibold tabular-nums">
                    {row.position}.º
                  </TableCell>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {row.xp}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {row.participants} / {row.members}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.participationRate}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-muted-foreground text-xs">{t("departmentNote")}</p>
        </>
      ) : null}
    </div>
  );
}
