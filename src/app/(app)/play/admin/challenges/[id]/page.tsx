import { ExternalLink, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { TranslationPanel } from "@/components/translations/translation-panel";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import {
  challengeCommandAction,
  deleteQuestionAction,
  saveChallengeAction,
} from "@/modules/play/admin-actions";
import { getAdminChallenge } from "@/modules/play/admin-queries";
import { challengeState } from "@/modules/play/challenge-state";
import { listCategories, listScoringRules } from "@/modules/play/queries";
import { ChallengeFields } from "../challenge-fields";
import { QuestionEditor } from "./question-editor";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; error?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  await requirePermission("play:manage");
  const challenge = await getAdminChallenge(id);
  return { title: challenge?.title };
}

type Command = "publish" | "unpublish" | "close" | "reopen" | "delete";

export default async function EditChallengePage({ params, searchParams }: PageProps) {
  await requirePermission("play:manage");
  const [{ id }, { notice, error }] = await Promise.all([params, searchParams]);
  const [t, challenge, categories, rules] = await Promise.all([
    getTranslations("play"),
    getAdminChallenge(id),
    listCategories(false),
    listScoringRules(false),
  ]);
  if (!challenge) notFound();
  const state = challengeState(challenge, new Date());
  const command = (name: Command) =>
    challengeCommandAction.bind(null, challenge.id, name);

  return (
    <div className="space-y-5">
      {notice ? (
        <Alert variant="success">
          {t.has(`admin.notices.${notice}`)
            ? t(`admin.notices.${notice}`)
            : t("admin.notices.saved")}
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="danger">
          {t.has(`errors.${error}`) ? t(`errors.${error}`) : t("errors.generic")}
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{challenge.title}</h2>
        <Badge variant={state === "active" ? "success" : "neutral"}>
          {t(`state.${state}`)}
        </Badge>
        {challenge.publication === "PUBLISHED" ? (
          <>
            <Link
              href={`/play/challenges/${challenge.slug}`}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <ExternalLink aria-hidden="true" />
              {t("admin.challenges.view")}
            </Link>
            <form action={command("unpublish")}>
              <Button type="submit" variant="secondary" size="sm">
                {t("admin.challenges.unpublish")}
              </Button>
            </form>
          </>
        ) : (
          <form action={command("publish")}>
            <Button type="submit" variant="accent" size="sm">
              {t("admin.challenges.publish")}
            </Button>
          </form>
        )}
        <form action={command(challenge.closedAt ? "reopen" : "close")}>
          <Button type="submit" variant="secondary" size="sm">
            {challenge.closedAt
              ? t("admin.challenges.reopen")
              : t("admin.challenges.close")}
          </Button>
        </form>
        {challenge._count.participations === 0 ? (
          <form action={command("delete")}>
            <Button type="submit" variant="ghost" size="sm" className="text-danger">
              <Trash2 aria-hidden="true" />
              {t("admin.challenges.delete")}
            </Button>
          </form>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card>
          <CardHeader>
            <CardTitle>{t("admin.challenges.details")}</CardTitle>
          </CardHeader>
          <CardContent>
            <PlayActionForm action={saveChallengeAction} submitLabel={t("admin.save")}>
              <ChallengeFields
                categories={categories}
                rules={rules}
                values={{
                  id: challenge.id,
                  title: challenge.title,
                  description: challenge.description,
                  instructions: challenge.instructions,
                  requirements: challenge.requirements,
                  categoryId: challenge.categoryId,
                  type: challenge.type,
                  scope: challenge.scope,
                  validationMethod: challenge.validationMethod,
                  scoringRuleId: challenge.scoringRuleId,
                  xpReward: challenge.xpReward,
                  startsAt: challenge.startsAt,
                  endsAt: challenge.endsAt,
                  maxParticipants: challenge.maxParticipants,
                  passingScore: challenge.passingScore,
                  maxAttempts: challenge.maxAttempts,
                  coverMediaId: challenge.coverMediaId,
                  isFeatured: challenge.isFeatured,
                }}
              />
            </PlayActionForm>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {challenge.validationMethod === "QUIZ" ? (
            <QuestionEditor
              challengeId={challenge.id}
              questions={challenge.questions}
              deleteAction={deleteQuestionAction}
            />
          ) : (
            <Card>
              <CardContent className="text-muted-foreground pt-5 text-sm">
                {t("admin.challenges.approvalInfo")}{" "}
                <Link href="/play/admin/submissions" className="text-primary underline">
                  {t("nav.adminSubmissions")}
                </Link>
              </CardContent>
            </Card>
          )}
          <TranslationPanel type="playChallenge" id={challenge.id} />
        </div>
      </div>
    </div>
  );
}
