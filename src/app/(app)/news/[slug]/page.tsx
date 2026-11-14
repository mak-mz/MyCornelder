import { ArrowLeft, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { UrgencyBadge } from "@/components/news/article-status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import { MediaView } from "@/components/media/media-view";
import { canEditArticle } from "@/modules/news/access";
import { getPublishedArticle, recordArticleRead } from "@/modules/news/queries";
import { ReadConfirmation } from "./read-confirmation";

interface ArticlePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await requirePermission("news:view");
  const article = await getPublishedArticle(slug, user.principal);
  return article ? { title: article.title, description: article.summary } : {};
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const user = await requirePermission("news:view");
  const article = await getPublishedArticle(slug, user.principal);
  if (!article) notFound();

  const [t, locale] = await Promise.all([getTranslations("news"), getLocale()]);
  await recordArticleRead(article.id, user.id);
  const html = renderMarkdown(article.body);
  const confirmed = article.reads.some((read) => read.confirmedAt !== null);
  const canEdit = canEditArticle(user.principal, article);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/news"
          className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("backToNews")}
        </Link>
        {canEdit ? (
          <Link
            href={`/news/manage/${article.id}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <Pencil aria-hidden="true" />
            {t("edit")}
          </Link>
        ) : null}
      </div>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <UrgencyBadge urgency={article.urgency} />
          {article.category ? (
            <Badge variant="info">{article.category.name}</Badge>
          ) : null}
          {article.department ? (
            <Link href={`/departments/${article.department.slug}`}>
              <Badge>{article.department.name}</Badge>
            </Link>
          ) : null}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{article.title}</h1>
        <p className="text-muted-foreground text-lg">{article.summary}</p>
        {article.featuredImage ? (
          <MediaView
            media={article.featuredImage}
            alt={article.title}
            className="aspect-video w-full rounded-lg"
          />
        ) : null}
        <p className="text-muted-foreground text-sm">
          {article.publishedAt ? formatDate(article.publishedAt, locale) : ""}
          {article.author.profile?.displayName
            ? ` · ${article.author.profile.displayName}`
            : ""}
        </p>
      </header>

      {article.requiresReadConfirm ? (
        <ReadConfirmation
          articleId={article.id}
          slug={article.slug}
          confirmed={confirmed}
        />
      ) : null}

      <div
        className="prose-headings:font-semibold prose-a:text-primary max-w-none space-y-4 text-[15px] leading-relaxed [&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-4 [&_h3]:text-lg [&_h3]:font-semibold [&_img]:rounded-md [&_li]:ml-5 [&_ol]:list-decimal [&_table]:w-full [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_ul]:list-disc"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {article.tags.length > 0 ? (
        <footer className="border-border flex flex-wrap items-center gap-1.5 border-t pt-4">
          <span className="text-muted-foreground text-xs">{t("tags")}:</span>
          {article.tags.map(({ tag }) => (
            <Link key={tag.slug} href={`/news?tag=${encodeURIComponent(tag.slug)}`}>
              <Badge>{tag.name}</Badge>
            </Link>
          ))}
        </footer>
      ) : null}
    </article>
  );
}
