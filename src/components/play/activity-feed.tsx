import { CheckCircle2, Clock, PlusCircle, XCircle } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { formatDateTime } from "@/lib/format";
import type { ActivityItem } from "@/modules/play/queries";

function ItemIcon({ item }: { item: ActivityItem }) {
  switch (item.kind) {
    case "badge":
      return <PlayIcon name={item.icon} className="text-primary size-4" />;
    case "approved":
      return <CheckCircle2 className="text-success size-4" aria-hidden="true" />;
    case "rejected":
      return <XCircle className="text-danger size-4" aria-hidden="true" />;
    case "submitted":
      return <Clock className="text-warning size-4" aria-hidden="true" />;
    case "xp":
    default:
      return <PlusCircle className="text-primary size-4" aria-hidden="true" />;
  }
}

export async function ActivityFeed({ items }: { items: ActivityItem[] }) {
  const [t, locale] = await Promise.all([getTranslations("play.activity"), getLocale()]);
  if (items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("empty")}</p>;
  }
  return (
    <ol className="space-y-3">
      {items.map((item, index) => (
        <li
          key={`${item.kind}-${item.at.getTime()}-${index}`}
          className="flex gap-3 text-sm"
        >
          <span className="bg-surface-muted mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full">
            <ItemIcon item={item} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="leading-snug">
              {item.kind === "xp" ? (
                t(item.points > 0 ? "xp" : "xpNegative", {
                  points: item.points,
                  label: item.label,
                })
              ) : item.kind === "badge" ? (
                t("badge", { label: item.label })
              ) : (
                <Link
                  href={`/play/challenges/${item.slug}`}
                  className="hover:text-primary"
                >
                  {t(item.kind, { label: item.label })}
                </Link>
              )}
            </p>
            <p className="text-muted-foreground text-xs">
              {formatDateTime(item.at, locale)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
