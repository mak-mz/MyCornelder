import { ClipboardCheck, MessageSquare, MessageSquarePlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { FeedbackStatusBadge } from "@/components/feedback/feedback-status-badge";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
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
import { can } from "@/modules/authorization/policy";
import { listOwnFeedback } from "@/modules/feedback/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface FeedbackPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("feedback") };
}

export default async function FeedbackPage({ searchParams }: FeedbackPageProps) {
  const user = await requirePermission("feedback:submit");
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("feedback"), getLocale()]);
  const result = await listOwnFeedback(user.id, parsePageRequest(params));
  const submitted = Array.isArray(params.submitted)
    ? params.submitted[0]
    : params.submitted;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            {can(user.principal, "feedback:review") ? (
              <Link
                href="/feedback/review"
                className={buttonVariants({ variant: "secondary" })}
              >
                <ClipboardCheck aria-hidden="true" />
                {t("review")}
              </Link>
            ) : null}
            <Link href="/feedback/new" className={buttonVariants()}>
              <MessageSquarePlus aria-hidden="true" />
              {t("new")}
            </Link>
          </>
        }
      />

      {submitted ? (
        <Alert variant="success" title={t("submittedTitle")}>
          {t("submittedAnonymous", { reference: submitted })}
        </Alert>
      ) : null}

      {result.items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={t("empty")}
          description={t("emptyHint")}
        />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.reference")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.subject")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.updated")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-mono text-xs">{item.reference}</TableCell>
                <TableCell>
                  <Link
                    href={`/feedback/${item.id}`}
                    className="font-medium hover:underline"
                  >
                    {item.subject}
                  </Link>
                  {item.category ? (
                    <p className="text-muted-foreground text-xs">{item.category.name}</p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <FeedbackStatusBadge status={item.status} />
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {formatDateTime(item.updatedAt, locale)}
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
