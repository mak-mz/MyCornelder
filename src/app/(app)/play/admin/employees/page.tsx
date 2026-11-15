import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { listPlayEmployees } from "@/modules/play/admin-queries";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminEmployees") };
}

export default async function PlayEmployeesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("play:manage");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  const [t, result] = await Promise.all([
    getTranslations("play.admin.employees"),
    listPlayEmployees(q, parsePageRequest(params, 25)),
  ]);

  return (
    <div className="space-y-4">
      <form role="search" className="flex max-w-md gap-2">
        <Input
          type="search"
          name="q"
          defaultValue={q}
          placeholder={t("search")}
          aria-label={t("search")}
        />
        <Button type="submit" variant="secondary">
          {t("searchButton")}
        </Button>
      </form>
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t("columns.employee")}</TableHeaderCell>
            <TableHeaderCell className="hidden md:table-cell">
              {t("columns.department")}
            </TableHeaderCell>
            <TableHeaderCell className="text-right">XP</TableHeaderCell>
            <TableHeaderCell className="hidden text-right sm:table-cell">
              {t("columns.completions")}
            </TableHeaderCell>
            <TableHeaderCell className="hidden text-right sm:table-cell">
              {t("columns.badges")}
            </TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {result.items.map((row) => (
            <TableRow key={row.userId}>
              <TableCell>
                <Link
                  href={`/play/admin/employees/${row.userId}`}
                  className="flex items-center gap-3 hover:underline"
                >
                  <Avatar name={row.displayName} src={row.photoUrl} size="sm" />
                  <span className="text-primary font-medium">{row.displayName}</span>
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground hidden md:table-cell">
                {row.department ?? "—"}
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums">
                {row.totalXp}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums sm:table-cell">
                {row.completions}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums sm:table-cell">
                {row.badges}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {result.items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      ) : null}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
