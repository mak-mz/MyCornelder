import { BellOff, CheckCheck, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requireUser } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/modules/notifications/actions";
import { listNotifications } from "@/modules/notifications/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface NotificationsPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications");
  return { title: t("title") };
}

export default async function NotificationsPage({
  searchParams,
}: NotificationsPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const [t, locale] = await Promise.all([getTranslations("notifications"), getLocale()]);
  const result = await listNotifications(user.id, parsePageRequest(params));
  const hasUnread = result.items.some((item) => item.readAt === null);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/notifications/settings"
              className={buttonVariants({ variant: "ghost" })}
            >
              <Settings aria-hidden="true" />
              {t("settings.title")}
            </Link>
            {hasUnread ? (
              <form action={markAllNotificationsReadAction}>
                <Button type="submit" variant="secondary">
                  <CheckCheck aria-hidden="true" />
                  {t("markAllRead")}
                </Button>
              </form>
            ) : null}
          </div>
        }
      />

      {result.items.length === 0 ? (
        <EmptyState icon={BellOff} title={t("empty")} description={t("emptyHint")} />
      ) : (
        <ul className="border-border bg-surface divide-border divide-y rounded-lg border">
          {result.items.map((item) => (
            <li
              key={item.id}
              className={cn(
                "flex items-start gap-3 px-4 py-3",
                item.readAt === null && "bg-info-soft/60",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-2 size-2 shrink-0 rounded-full",
                  item.readAt === null ? "bg-accent" : "bg-border",
                )}
              />
              <div className="min-w-0 flex-1">
                {item.href ? (
                  <Link href={item.href} className="font-medium hover:underline">
                    {item.title}
                  </Link>
                ) : (
                  <p className="font-medium">{item.title}</p>
                )}
                {item.body ? (
                  <p className="text-muted-foreground text-sm">{item.body}</p>
                ) : null}
                <p className="text-muted-foreground mt-1 text-xs">
                  {formatDateTime(item.createdAt, locale)} · {t(`types.${item.type}`)}
                </p>
              </div>
              {item.readAt === null ? (
                <form action={markNotificationReadAction.bind(null, item.id)}>
                  <Button type="submit" variant="ghost" size="sm">
                    {t("markRead")}
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
