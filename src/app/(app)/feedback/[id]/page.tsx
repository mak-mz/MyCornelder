import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { FeedbackStatusBadge } from "@/components/feedback/feedback-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { getOwnFeedback } from "@/modules/feedback/queries";

interface OwnFeedbackPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: OwnFeedbackPageProps): Promise<Metadata> {
  const { id } = await params;
  const user = await requirePermission("feedback:submit");
  const feedback = await getOwnFeedback(id, user.id);
  return feedback ? { title: `${feedback.reference} · ${feedback.subject}` } : {};
}

export default async function OwnFeedbackPage({ params }: OwnFeedbackPageProps) {
  const { id } = await params;
  const user = await requirePermission("feedback:submit");
  const feedback = await getOwnFeedback(id, user.id);
  if (!feedback) notFound();
  const [t, locale] = await Promise.all([getTranslations("feedback"), getLocale()]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/feedback"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToList")}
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
        </div>
        <p className="text-muted-foreground text-xs">
          {formatDateTime(feedback.createdAt, locale)}
        </p>
      </header>

      <Card>
        <CardContent className="pt-5">
          <p className="text-sm whitespace-pre-line">{feedback.body}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("replies")}</CardTitle>
        </CardHeader>
        <CardContent>
          {feedback.comments.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("noReplies")}</p>
          ) : (
            <ul className="space-y-4">
              {feedback.comments.map((comment) => (
                <li key={comment.id} className="border-border border-l-2 pl-3">
                  <p className="text-sm whitespace-pre-line">{comment.body}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {comment.author.profile?.displayName ?? t("team")} ·{" "}
                    {formatDateTime(comment.createdAt, locale)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
