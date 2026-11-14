import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FeedbackStatusBadge } from "@/components/feedback/feedback-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import {
  listFeedbackCategories,
  listFeedbackForReview,
} from "@/modules/feedback/queries";
import { FEEDBACK_STATUSES } from "@/modules/feedback/schemas";

type SearchParams = Record<string, string | string[] | undefined>;

interface ReviewPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("feedback");
  return { title: t("review") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

export default async function FeedbackReviewPage({ searchParams }: ReviewPageProps) {
  await requirePermission("feedback:review");
  const params = await searchParams;
  const [t, locale, categories] = await Promise.all([
    getTranslations("feedback"),
    getLocale(),
    listFeedbackCategories(),
  ]);
  const rawStatus = single(params.status);
  const status = FEEDBACK_STATUSES.find((entry) => entry === rawStatus);
  const result = await listFeedbackForReview(
    { status, categoryId: single(params.category) },
    parsePageRequest(params),
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("reviewTitle")} description={t("reviewDescription")} />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="w-52">
          <span className="text-muted-foreground mb-1 block text-xs">
            {t("columns.status")}
          </span>
          <Select id="status" name="status" defaultValue={status ?? ""}>
            <option value="">{t("allStatuses")}</option>
            {FEEDBACK_STATUSES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`status.${entry}`)}
              </option>
            ))}
          </Select>
        </label>
        <label className="w-52">
          <span className="text-muted-foreground mb-1 block text-xs">
            {t("form.category")}
          </span>
          <Select
            id="category"
            name="category"
            defaultValue={single(params.category) ?? ""}
          >
            <option value="">{t("allCategories")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          {t("applyFilter")}
        </Button>
      </form>

      {result.items.length === 0 ? (
        <EmptyState icon={Inbox} title={t("reviewEmpty")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.reference")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.subject")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.author")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.priority")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.created")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-mono text-xs">{item.reference}</TableCell>
                <TableCell>
                  <Link
                    href={`/feedback/review/${item.id}`}
                    className="font-medium hover:underline"
                  >
                    {item.subject}
                  </Link>
                  {item.category ? (
                    <p className="text-muted-foreground text-xs">{item.category.name}</p>
                  ) : null}
                </TableCell>
                <TableCell>
                  {item.isAnonymous ? (
                    <Badge>{t("anonymous")}</Badge>
                  ) : (
                    (item.authorName ?? "—")
                  )}
                </TableCell>
                <TableCell>{t(`priority.${item.priority}`)}</TableCell>
                <TableCell>
                  <FeedbackStatusBadge status={item.status} />
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {formatDateTime(item.createdAt, locale)}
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
