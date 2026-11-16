import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ModerationButtons } from "@/components/pulse/admin/moderation-buttons";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireUser } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { can } from "@/modules/authorization/policy";
import { pulseAdminTabs } from "@/modules/pulse/admin-access";
import {
  type ModerationItem,
  listHiddenContent,
  listReportQueue,
} from "@/modules/pulse/moderation-queries";
import { postHref } from "@/modules/pulse/notify";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulseAdmin");
  // A layout's title template does not apply to the layout's own index page.
  return { title: `${t("tabs.moderation")} · ${t("title")}` };
}

interface ItemSummaryProps {
  item: ModerationItem;
  kindLabel: string;
  openLabel: string;
  locale: string;
}

function ItemSummary({ item, kindLabel, openLabel, locale }: ItemSummaryProps) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <Badge variant="neutral">{kindLabel}</Badge>
        <Link
          href={`/directory/${item.authorId}`}
          className="font-medium hover:underline"
        >
          {item.authorName}
        </Link>
        <span>{formatDateTime(item.createdAt, locale)}</span>
        {item.community ? <span>· {item.community}</span> : null}
      </p>
      <p className="text-sm break-words whitespace-pre-line">{item.text}</p>
      {/* Hidden content is out of the feed for everyone, moderators included. */}
      {item.hiddenAt ? null : (
        <Link
          href={postHref(item.postId)}
          className="text-primary text-xs hover:underline"
        >
          {openLabel}
        </Link>
      )}
    </div>
  );
}

/** Reported content, most reported first, and recently hidden content. */
export default async function PulseModerationPage() {
  const user = await requireUser();
  if (!can(user.principal, "pulse:moderate")) {
    const first = pulseAdminTabs(user.principal)[0];
    redirect(first?.href ?? "/");
  }
  const [t, tr, locale, queue, hidden] = await Promise.all([
    getTranslations("pulseAdmin.moderation"),
    getTranslations("pulse.report.reasons"),
    getLocale(),
    listReportQueue(),
    listHiddenContent(),
  ]);
  const kindLabel = (kind: "post" | "comment") => t(`kinds.${kind}`);

  return (
    <div className="space-y-6">
      <section aria-labelledby="queue-title" className="space-y-3">
        <h2 id="queue-title" className="text-lg font-semibold">
          {t("queueTitle", { count: queue.length })}
        </h2>
        {queue.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={t("queueEmpty")}
            description={t("queueEmptyHint")}
          />
        ) : (
          <ul className="space-y-3">
            {queue.map((entry) => (
              <li
                key={`${entry.target.kind}:${entry.target.id}`}
                aria-label={entry.text.slice(0, 60)}
                className="border-border bg-surface space-y-3 rounded-lg border p-4"
              >
                <ItemSummary
                  item={entry}
                  kindLabel={kindLabel(entry.target.kind)}
                  openLabel={t(`open.${entry.target.kind}`)}
                  locale={locale}
                />
                <p className="flex flex-wrap items-center gap-1.5 text-xs">
                  <Badge variant="danger">
                    {t("reports", { count: entry.reports.count })}
                  </Badge>
                  {Object.entries(entry.reports.reasons).map(([reason, count]) => (
                    <Badge key={reason} variant="neutral">
                      {tr.has(reason) ? tr(reason) : reason}
                      {count > 1 ? ` × ${count}` : ""}
                    </Badge>
                  ))}
                  {entry.hiddenAt ? (
                    <Badge variant="warning">{t("alreadyHidden")}</Badge>
                  ) : null}
                </p>
                <ModerationButtons
                  kind={entry.target.kind}
                  id={entry.target.id}
                  mode="queue"
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>{t("hiddenTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {hidden.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("hiddenEmpty")}</p>
          ) : (
            <ul className="divide-border divide-y">
              {hidden.map((item) => (
                <li
                  key={`${item.target.kind}:${item.target.id}`}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <ItemSummary
                    item={item}
                    kindLabel={kindLabel(item.target.kind)}
                    openLabel={t(`open.${item.target.kind}`)}
                    locale={locale}
                  />
                  <ModerationButtons
                    kind={item.target.kind}
                    id={item.target.id}
                    mode="hidden"
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
