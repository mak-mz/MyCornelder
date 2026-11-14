import { CalendarDays, CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArticleStatusBadge } from "@/components/news/article-status-badge";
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
import { requireUser } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { canAccessEventManagement } from "@/modules/events/access";
import { listManagedEvents } from "@/modules/events/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface ManageEventsPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("events");
  return { title: t("manage") };
}

export default async function ManageEventsPage({ searchParams }: ManageEventsPageProps) {
  const user = await requireUser();
  if (!canAccessEventManagement(user.principal)) forbidden();
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("events"), getLocale()]);
  const result = await listManagedEvents(user.principal, parsePageRequest(params));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("manageTitle")}
        description={t("manageDescription")}
        actions={
          <Link href="/events/manage/new" className={buttonVariants()}>
            <CalendarPlus aria-hidden="true" />
            {t("newEvent")}
          </Link>
        }
      />
      {result.items.length === 0 ? (
        <EmptyState icon={CalendarDays} title={t("manageEmpty")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.title")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.when")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.department")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.going")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <Link
                    href={`/events/manage/${event.id}`}
                    className="font-medium hover:underline"
                  >
                    {event.title}
                  </Link>
                  <p className="text-muted-foreground text-xs">
                    {t(`kinds.${event.kind}`)}
                  </p>
                </TableCell>
                <TableCell>
                  <ArticleStatusBadge status={event.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(event.startsAt, locale)}
                </TableCell>
                <TableCell>{event.department?.name ?? "—"}</TableCell>
                <TableCell>{event._count.rsvps}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
