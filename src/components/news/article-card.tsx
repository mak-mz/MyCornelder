import { Pin } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { MediaView } from "@/components/media/media-view";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import type { ArticleCard as ArticleCardData } from "@/modules/news/queries";
import { UrgencyBadge } from "./article-status-badge";

interface ArticleCardProps {
  article: ArticleCardData;
  variant?: "default" | "compact";
}

export function ArticleCard({ article, variant = "default" }: ArticleCardProps) {
  const locale = useLocale();
  const t = useTranslations("news");
  const compact = variant === "compact";

  return (
    <article className="border-border bg-surface hover:border-accent/50 flex flex-col gap-2 overflow-hidden rounded-lg border p-4 shadow-xs transition-colors">
      {article.featuredImage && !compact ? (
        <Link
          href={`/news/${article.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="-mx-4 -mt-4 mb-1 block"
        >
          <MediaView
            media={article.featuredImage}
            controls={false}
            className="aspect-video w-full"
          />
        </Link>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5">
        {article.isPinned ? (
          <span className="text-gold inline-flex items-center gap-1 text-xs font-medium">
            <Pin className="size-3.5" aria-hidden="true" />
            {t("pinned")}
          </span>
        ) : null}
        <UrgencyBadge urgency={article.urgency} />
        {article.category ? <Badge variant="info">{article.category.name}</Badge> : null}
        {article.department ? <Badge>{article.department.name}</Badge> : null}
      </div>
      <h3 className={compact ? "text-base font-semibold" : "text-lg font-semibold"}>
        <Link href={`/news/${article.slug}`} className="hover:underline">
          {article.title}
        </Link>
      </h3>
      {!compact ? (
        <p className="text-muted-foreground line-clamp-3 text-sm">{article.summary}</p>
      ) : null}
      <p className="text-muted-foreground mt-auto text-xs">
        {article.publishedAt ? formatDate(article.publishedAt, locale) : ""}
        {article.author.profile?.displayName
          ? ` · ${article.author.profile.displayName}`
          : ""}
      </p>
    </article>
  );
}
