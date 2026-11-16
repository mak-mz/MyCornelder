import { ArrowLeft, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { IdeaStatusBadge } from "@/components/pulse/idea-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import { can } from "@/modules/authorization/policy";
import { getIdea } from "@/modules/ideas/queries";
import { ReviewForm } from "./review-form";

interface IdeaPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: IdeaPageProps): Promise<Metadata> {
  const { id } = await params;
  const user = await requirePermission("ideas:submit");
  const idea = await getIdea(user.principal, id);
  return { title: idea?.title ?? "" };
}

export default async function IdeaPage({ params }: IdeaPageProps) {
  const { id } = await params;
  const user = await requirePermission("ideas:submit");
  const idea = await getIdea(user.principal, id);
  if (!idea) notFound();
  const [t, locale] = await Promise.all([getTranslations("pulse.ideas"), getLocale()]);
  const isReviewer = can(user.principal, "ideas:review");

  return (
    <div className="space-y-4">
      <Link
        href="/pulse/ideas"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("title")}
      </Link>

      <article className="border-border bg-surface space-y-4 rounded-lg border p-5">
        <header className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <IdeaStatusBadge status={idea.status} />
            <Badge variant="info">{t(`categories.${idea.category}`)}</Badge>
            <span className="text-muted-foreground text-xs">{idea.reference}</span>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">{idea.title}</h2>
          <p className="text-muted-foreground text-xs">
            {idea.isAnonymous
              ? t("anonymous")
              : (idea.author?.profile?.displayName ?? "—")}
            {" · "}
            {formatDate(idea.createdAt, locale)}
          </p>
        </header>
        <p className="text-sm whitespace-pre-line">{idea.description}</p>
        {idea.attachments.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={t("form.attachments")}>
            {idea.attachments.map(({ asset }) => (
              <li key={asset.id}>
                <a
                  href={mediaUrl(asset.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="border-border block size-24 overflow-hidden rounded-md border"
                >
                  {asset.kind === "pdf" ? (
                    <span className="bg-surface-muted flex size-full flex-col items-center justify-center gap-1 text-xs">
                      <FileText className="size-6" aria-hidden="true" />
                      PDF
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
                    <img
                      src={mediaUrl(asset.id)}
                      alt={t("attachmentAlt")}
                      className="size-full object-cover"
                    />
                  )}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
      </article>

      {idea.response ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("responseTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-sm whitespace-pre-line">{idea.response}</p>
            <p className="text-muted-foreground text-xs">
              {[
                idea.respondedBy?.profile?.displayName,
                formatDateTime(idea.statusChangedAt, locale),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {isReviewer ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("review.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ReviewForm ideaId={idea.id} status={idea.status} response={idea.response} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
