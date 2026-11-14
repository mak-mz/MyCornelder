import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getFeedbackForReview, listReviewers } from "@/modules/feedback/queries";
import { FeedbackStatusBadge } from "@/components/feedback/feedback-status-badge";
import { CommentForm, ReviewStatusForm } from "./review-forms";

interface ReviewDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ReviewDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const feedback = await getFeedbackForReview(id);
  return feedback ? { title: `${feedback.reference} · ${feedback.subject}` } : {};
}

export default async function FeedbackReviewDetailPage({
  params,
}: ReviewDetailPageProps) {
  const { id } = await params;
  await requirePermission("feedback:review");
  const feedback = await getFeedbackForReview(id);
  if (!feedback) notFound();
  const [t, locale, reviewers] = await Promise.all([
    getTranslations("feedback"),
    getLocale(),
    listReviewers(),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href="/feedback/review"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToReview")}
      </Link>

      <header className="space-y-2">
        <p className="text-muted-foreground font-mono text-xs">{feedback.reference}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{feedback.subject}</h1>
        <div className="flex flex-wrap gap-1.5">
          <FeedbackStatusBadge status={feedback.status} />
          <Badge>{t(`priority.${feedback.priority}`)}</Badge>
          {feedback.category ? (
            <Badge variant="info">{feedback.category.name}</Badge>
          ) : null}
          {feedback.isAnonymous ? (
            <Badge variant="warning">{t("anonymous")}</Badge>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs">
          {feedback.isAnonymous
            ? t("anonymousAuthor")
            : (feedback.author?.profile?.displayName ?? "—")}{" "}
          · {formatDateTime(feedback.createdAt, locale)}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Card>
            <CardContent className="pt-5">
              <p className="text-sm whitespace-pre-line">{feedback.body}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("conversation")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {feedback.comments.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noComments")}</p>
              ) : (
                <ul className="space-y-4">
                  {feedback.comments.map((comment) => (
                    <li
                      key={comment.id}
                      className={cn(
                        "border-l-2 pl-3",
                        comment.isInternal ? "border-warning" : "border-success",
                      )}
                    >
                      <p className="text-sm whitespace-pre-line">{comment.body}</p>
                      <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                        {comment.isInternal ? (
                          <Lock className="size-3" aria-hidden="true" />
                        ) : null}
                        {comment.isInternal ? t("internalNote") : t("replyToAuthor")} ·{" "}
                        {comment.author.profile?.displayName ?? "—"} ·{" "}
                        {formatDateTime(comment.createdAt, locale)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <CommentForm
                feedbackId={feedback.id}
                canReplyToAuthor={!feedback.isAnonymous}
              />
            </CardContent>
          </Card>
        </div>

        <aside>
          <Card>
            <CardHeader>
              <CardTitle>{t("triage")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ReviewStatusForm
                feedbackId={feedback.id}
                status={feedback.status}
                priority={feedback.priority}
                assigneeId={feedback.assigneeId}
                reviewers={reviewers.map((reviewer) => ({
                  id: reviewer.id,
                  name: reviewer.profile?.displayName ?? reviewer.id,
                }))}
              />
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
