import { ArrowLeft, CalendarClock, ListChecks, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import { can } from "@/modules/authorization/policy";
import { getChallengeDetail } from "@/modules/play/queries";
import { ParticipationForm } from "./participation-form";
import { QuizForm } from "./quiz-form";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await requirePermission("play:view");
  const challenge = await getChallengeDetail(decodeURIComponent(slug), user.id);
  return { title: challenge?.title };
}

const MARKDOWN_CLASS =
  "max-w-none space-y-3 text-[15px] leading-relaxed [&_a]:text-primary [&_a]:underline [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc";

export default async function ChallengePage({ params }: PageProps) {
  const user = await requirePermission("play:view");
  const { slug } = await params;
  const [t, locale, challenge] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    getChallengeDetail(decodeURIComponent(slug), user.id),
  ]);
  if (!challenge) notFound();
  const canParticipate = can(user.principal, "play:participate");
  const showQuiz =
    canParticipate && !challenge.block && challenge.validationMethod === "QUIZ";

  return (
    <div className="space-y-5">
      <Link
        href="/play/challenges"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("detail.back")}
      </Link>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <article className="min-w-0 space-y-5">
          {challenge.coverUrl ? (
            <div className="bg-surface-muted aspect-[16/6] overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media */}
              <img src={challenge.coverUrl} alt="" className="size-full object-cover" />
            </div>
          ) : null}
          <header className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-primary inline-flex items-center gap-1 font-medium">
                <PlayIcon name={challenge.category.icon} className="size-4" />
                {challenge.category.name}
              </span>
              <Badge variant={challenge.state === "active" ? "success" : "neutral"}>
                {t(`state.${challenge.state}`)}
              </Badge>
              <Badge>{t(`types.${challenge.type}`)}</Badge>
              {challenge.scope === "DEPARTMENT" ? (
                <Badge variant="info">{t("card.team")}</Badge>
              ) : null}
            </div>
            <h2 className="text-xl font-semibold tracking-tight">{challenge.title}</h2>
            <p className="text-muted-foreground">{challenge.description}</p>
          </header>

          {challenge.instructions ? (
            <section aria-labelledby="instructions" className="space-y-2">
              <h3 id="instructions" className="font-semibold">
                {challenge.type === "KNOWLEDGE"
                  ? t("detail.learn")
                  : t("detail.instructions")}
              </h3>
              <div
                className={MARKDOWN_CLASS}
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(challenge.instructions),
                }}
              />
            </section>
          ) : null}

          {challenge.requirements ? (
            <section aria-labelledby="requirements" className="space-y-1">
              <h3 id="requirements" className="font-semibold">
                {t("detail.requirements")}
              </h3>
              <p className="text-sm whitespace-pre-line">{challenge.requirements}</p>
            </section>
          ) : null}

          {challenge.scope === "DEPARTMENT" ? (
            <section aria-labelledby="departments" className="space-y-2">
              <h3 id="departments" className="font-semibold">
                {t("detail.departments")}
              </h3>
              <p className="text-muted-foreground text-sm">
                {t("detail.departmentsHint")}
              </p>
              {challenge.departments.length === 0 ? (
                <p className="text-sm">{t("detail.noDepartments")}</p>
              ) : (
                <ul className="divide-border divide-y text-sm">
                  {challenge.departments.map((row) => (
                    <li key={row.name} className="flex justify-between gap-3 py-2">
                      <span>{row.name}</span>
                      <span className="tabular-nums">
                        {t("detail.validated", { count: row.participants })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </article>

        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-3 pt-5 text-sm">
              <p className="text-2xl font-semibold">+{challenge.xp} XP</p>
              <ul className="text-muted-foreground space-y-1.5">
                <li className="flex items-start gap-2">
                  <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {challenge.endsAt
                    ? t("detail.period", {
                        start: formatDateTime(challenge.startsAt, locale),
                        end: formatDateTime(challenge.endsAt, locale),
                      })
                    : t("detail.from", {
                        start: formatDateTime(challenge.startsAt, locale),
                      })}
                </li>
                <li className="flex items-center gap-2">
                  <Users className="size-4 shrink-0" aria-hidden="true" />
                  {challenge.maxParticipants
                    ? t("card.placesOf", {
                        count: challenge.participants,
                        max: challenge.maxParticipants,
                      })
                    : t("card.participantCount", { count: challenge.participants })}
                </li>
                {challenge.validationMethod === "QUIZ" ? (
                  <li className="flex items-start gap-2">
                    <ListChecks className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t("detail.quizRules", {
                      count: challenge.questions.length,
                      score: challenge.passingScore ?? 70,
                      attempts: challenge.maxAttempts,
                    })}
                  </li>
                ) : (
                  <li className="flex items-start gap-2">
                    <ListChecks className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {t("detail.approvalRule")}
                  </li>
                )}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("detail.yourParticipation")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {challenge.own?.status === "APPROVED" ? (
                <Alert variant="success">{t("detail.completed")}</Alert>
              ) : null}
              {challenge.own?.status === "PENDING" ? (
                <Alert variant="warning">{t("detail.pending")}</Alert>
              ) : null}
              {challenge.own?.status === "REJECTED" ? (
                <Alert variant="danger" title={t("detail.rejected")}>
                  {challenge.own.reviewNote ?? ""}
                </Alert>
              ) : null}
              {challenge.lastAttempt && challenge.own?.status !== "APPROVED" ? (
                <p className="text-muted-foreground text-sm">
                  {t("detail.lastAttempt", {
                    score: challenge.lastAttempt.score,
                    used: challenge.attemptsUsed,
                    max: challenge.maxAttempts,
                  })}
                </p>
              ) : null}

              {!canParticipate ? (
                <p className="text-muted-foreground text-sm">
                  {t("detail.cannotParticipate")}
                </p>
              ) : null}
              {canParticipate &&
              challenge.block &&
              challenge.block !== "already_participating" ? (
                <p className="text-muted-foreground text-sm">
                  {t(`block.${challenge.block}`)}
                </p>
              ) : null}
              {showQuiz ? (
                <p className="text-muted-foreground text-sm">{t("detail.quizBelow")}</p>
              ) : null}
              {/* Always mounted, so the confirmation survives the page refresh. */}
              {canParticipate && challenge.validationMethod === "APPROVAL" ? (
                <ParticipationForm
                  challengeId={challenge.id}
                  open={!challenge.block}
                  resubmit={challenge.own?.status === "REJECTED"}
                />
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Always mounted, so the result survives the page refresh after scoring. */}
      {canParticipate && challenge.validationMethod === "QUIZ" ? (
        <QuizForm
          challengeId={challenge.id}
          questions={challenge.questions}
          open={showQuiz}
          title={t("quiz.title")}
        />
      ) : null}
    </div>
  );
}
