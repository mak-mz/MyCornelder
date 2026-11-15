import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AdjustEntry } from "@/components/play/adjust-entry";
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
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { TRANSACTION_SOURCES, listAllTransactions } from "@/modules/play/admin-queries";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminPoints") };
}

const chip = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-surface text-foreground hover:bg-surface-muted",
  );

export default async function PointsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const admin = await requirePermission("play:manage");
  const params = await searchParams;
  const source = typeof params.source === "string" ? params.source : undefined;
  const [t, locale, result] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    listAllTransactions({ source }, parsePageRequest(params, 25)),
  ]);

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground max-w-3xl text-sm">{t("admin.points.intro")}</p>
      <nav aria-label={t("admin.points.filter")}>
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link href="/play/admin/points" className={chip(!source)}>
              {t("admin.points.all")}
            </Link>
          </li>
          {TRANSACTION_SOURCES.map((item) => (
            <li key={item}>
              <Link
                href={`/play/admin/points?source=${item}`}
                className={chip(source === item)}
              >
                {t(`source.${item}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t("progress.columns.date")}</TableHeaderCell>
            <TableHeaderCell>{t("admin.points.columns.employee")}</TableHeaderCell>
            <TableHeaderCell>{t("progress.columns.description")}</TableHeaderCell>
            <TableHeaderCell className="hidden lg:table-cell">
              {t("admin.points.columns.by")}
            </TableHeaderCell>
            <TableHeaderCell className="text-right">XP</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {result.items.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className="text-muted-foreground whitespace-nowrap">
                {formatDateTime(entry.createdAt, locale)}
              </TableCell>
              <TableCell>
                <Link
                  href={`/play/admin/employees/${entry.userId}`}
                  className="text-primary hover:underline"
                >
                  {entry.employee}
                </Link>
              </TableCell>
              <TableCell>
                <span className="block">{entry.challenge ?? entry.description}</span>
                <span className="text-muted-foreground block text-xs">
                  {t(`source.${entry.source}`)}
                  {entry.challenge && entry.source !== "CHALLENGE"
                    ? ` · ${entry.description}`
                    : ""}
                  {entry.corrections > 0
                    ? ` · ${t("admin.points.corrected", { count: entry.corrections })}`
                    : ""}
                </span>
                {entry.userId !== admin.id ? (
                  <AdjustEntry entryId={entry.id} points={entry.points} />
                ) : null}
              </TableCell>
              <TableCell className="text-muted-foreground hidden lg:table-cell">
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
      {result.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("overview.noXp")}</p>
      ) : null}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
