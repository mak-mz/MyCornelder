import { Plus, Swords } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { listAdminChallenges } from "@/modules/play/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminChallenges") };
}

const STATE_VARIANT = {
  draft: "neutral",
  scheduled: "info",
  active: "success",
  ended: "neutral",
  closed: "warning",
} as const;

export default async function AdminChallengesPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  await requirePermission("play:manage");
  const { notice } = await searchParams;
  const [t, locale, challenges] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    listAdminChallenges(),
  ]);

  return (
    <div className="space-y-4">
      {notice === "deleted" ? (
        <Alert variant="success">{t("admin.notices.deleted")}</Alert>
      ) : null}
      <div className="flex justify-end">
        <Link
          href="/play/admin/challenges/new"
          className={buttonVariants({ variant: "accent" })}
        >
          <Plus aria-hidden="true" />
          {t("admin.challenges.new")}
        </Link>
      </div>
      {challenges.length === 0 ? (
        <EmptyState
          icon={Swords}
          title={t("admin.challenges.empty")}
          description={t("admin.challenges.emptyHint")}
        />
      ) : (
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t("admin.challenges.columns.title")}</TableHeaderCell>
              <TableHeaderCell className="hidden md:table-cell">
                {t("admin.challenges.columns.type")}
              </TableHeaderCell>
              <TableHeaderCell>{t("admin.challenges.columns.state")}</TableHeaderCell>
              <TableHeaderCell className="hidden lg:table-cell">
                {t("admin.challenges.columns.dates")}
              </TableHeaderCell>
              <TableHeaderCell className="text-right">XP</TableHeaderCell>
              <TableHeaderCell className="hidden text-right sm:table-cell">
                {t("admin.challenges.columns.participants")}
              </TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {challenges.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link
                    href={`/play/admin/challenges/${row.id}`}
                    className="text-primary font-medium hover:underline"
                  >
                    {row.title}
                  </Link>
                  <span className="text-muted-foreground block text-xs">
                    {row.category.name}
                  </span>
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {t(`types.${row.type}`)}
                  {row.scope === "DEPARTMENT" ? ` · ${t("card.team")}` : ""}
                </TableCell>
                <TableCell>
                  <Badge variant={STATE_VARIANT[row.state]}>
                    {t(`state.${row.state}`)}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground hidden whitespace-nowrap lg:table-cell">
                  {formatDate(row.startsAt, locale)}
                  {row.endsAt ? ` → ${formatDate(row.endsAt, locale)}` : ""}
                </TableCell>
                <TableCell className="text-right tabular-nums">{row.xp}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {row.approved}
                  {row.pending > 0 ? (
                    <span className="text-warning"> (+{row.pending})</span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
