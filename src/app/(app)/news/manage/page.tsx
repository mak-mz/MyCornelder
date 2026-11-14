import { FilePlus2, Newspaper } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArticleStatusBadge } from "@/components/news/article-status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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
import type { ContentStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { canAccessEditorial } from "@/modules/news/access";
import { listEditorialArticles } from "@/modules/news/queries";

const STATUSES: ContentStatus[] = [
  "DRAFT",
  "IN_REVIEW",
  "SCHEDULED",
  "PUBLISHED",
  "ARCHIVED",
];

type SearchParams = Record<string, string | string[] | undefined>;

interface ManagePageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("news");
  return { title: t("manage") };
}

export default async function ManageNewsPage({ searchParams }: ManagePageProps) {
  const user = await requireUser();
  if (!canAccessEditorial(user.principal)) forbidden();
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("news"), getLocale()]);

  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = STATUSES.find((entry) => entry === rawStatus);
  const result = await listEditorialArticles(
    user.principal,
    { status },
    parsePageRequest(params),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("manageTitle")}
        description={t("manageDescription")}
        actions={
          <Link href="/news/manage/new" className={buttonVariants()}>
            <FilePlus2 aria-hidden="true" />
            {t("newArticle")}
          </Link>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="w-56">
          <span className="text-muted-foreground mb-1 block text-xs">
            {t("filterStatus")}
          </span>
          <Select id="status" name="status" defaultValue={status ?? ""}>
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`status.${entry}`)}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          {t("applyFilter")}
        </Button>
      </form>

      {result.items.length === 0 ? (
        <EmptyState icon={Newspaper} title={t("manageEmpty")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.title")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.department")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.author")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.updated")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((article) => (
              <TableRow key={article.id}>
                <TableCell>
                  <Link
                    href={`/news/manage/${article.id}`}
                    className="font-medium hover:underline"
                  >
                    {article.title}
                  </Link>
                  {article.category ? (
                    <p className="text-muted-foreground text-xs">
                      {article.category.name}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <ArticleStatusBadge status={article.status} />
                  {article.status === "SCHEDULED" && article.scheduledFor ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {formatDateTime(article.scheduledFor, locale)}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell>{article.department?.name ?? "—"}</TableCell>
                <TableCell>{article.author.profile?.displayName ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {formatDateTime(article.updatedAt, locale)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
