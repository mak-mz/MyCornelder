import { TranslationPanel } from "@/components/translations/translation-panel";
import { Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArticleStatusBadge } from "@/components/news/article-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { formatDateTime, toDateTimeLocalValue } from "@/lib/format";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import {
  canEditArticle,
  canPublishArticle,
  manageableDepartmentIds,
} from "@/modules/news/access";
import { audienceSelectionFromRows } from "@/modules/news/audience";
import { getArticleForEdit, listCategories } from "@/modules/news/queries";
import { allowedTransitions } from "@/modules/news/workflow";
import { ArticleForm } from "../article-form";
import { StatusActions } from "../status-actions";

interface EditArticlePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: EditArticlePageProps): Promise<Metadata> {
  const { id } = await params;
  const article = await getArticleForEdit(id);
  return { title: article?.title ?? "" };
}

export default async function EditArticlePage({ params }: EditArticlePageProps) {
  const { id } = await params;
  const user = await requireUser();
  const article = await getArticleForEdit(id);
  if (!article) notFound();
  if (!canEditArticle(user.principal, article)) forbidden();

  const [t, locale, categories, departments, locations] = await Promise.all([
    getTranslations("news"),
    getLocale(),
    listCategories(),
    listDepartmentOptions(),
    listLocationOptions(),
  ]);
  const publisher = canPublishArticle(user.principal, article);
  const transitions = allowedTransitions(article.status, publisher);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={article.title}
        eyebrow={<ArticleStatusBadge status={article.status} />}
        actions={
          article.status === "PUBLISHED" ? (
            <Link
              href={`/news/${article.slug}`}
              className={buttonVariants({ variant: "secondary" })}
            >
              <Eye aria-hidden="true" />
              {t("viewPublished")}
            </Link>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ArticleForm
          values={{
            id: article.id,
            title: article.title,
            summary: article.summary,
            body: article.body,
            categoryId: article.categoryId,
            departmentId: article.departmentId,
            featuredImage: article.featuredImage,
            urgency: article.urgency,
            isFeatured: article.isFeatured,
            isPinned: article.isPinned,
            requiresReadConfirm: article.requiresReadConfirm,
            allowComments: article.allowComments,
            allowReactions: article.allowReactions,
            tags: article.tags.map(({ tag }) => tag.name).join(", "),
            audience: audienceSelectionFromRows(article.audiences),
          }}
          categories={categories}
          departments={departments}
          locations={locations}
          roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
          restrictedDepartmentIds={manageableDepartmentIds(user.principal)}
          canPublish={publisher}
        />

        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("workflow")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <dl className="text-muted-foreground space-y-1 text-xs">
                {article.publishedAt ? (
                  <div>
                    <dt className="inline">{t("publishedAt")}: </dt>
                    <dd className="inline">
                      {formatDateTime(article.publishedAt, locale)}
                    </dd>
                  </div>
                ) : null}
                {article.scheduledFor ? (
                  <div>
                    <dt className="inline">{t("scheduledFor")}: </dt>
                    <dd className="inline">
                      {formatDateTime(article.scheduledFor, locale)}
                    </dd>
                  </div>
                ) : null}
                {article.requiresReadConfirm ? (
                  <div>
                    <dt className="inline">{t("confirmations")}: </dt>
                    <dd className="inline">{article._count.reads}</dd>
                  </div>
                ) : null}
              </dl>
              {transitions.length === 0 && !publisher ? (
                <p className="text-muted-foreground text-sm">{t("noTransitions")}</p>
              ) : null}
              <StatusActions
                articleId={article.id}
                current={article.status}
                transitions={transitions}
                scheduledFor={toDateTimeLocalValue(article.scheduledFor)}
                canDelete={publisher}
              />
            </CardContent>
          </Card>
        </aside>
      </div>
      <TranslationPanel type="article" id={article.id} />
    </div>
  );
}
