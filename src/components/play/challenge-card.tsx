import { CalendarClock, Users } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChallengeCard as ChallengeCardData } from "@/modules/play/queries";

const STATE_VARIANT = {
  draft: "neutral",
  scheduled: "info",
  active: "success",
  ended: "neutral",
  closed: "neutral",
} as const;

const OWN_VARIANT = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
} as const;

export async function ChallengeCard({ challenge }: { challenge: ChallengeCardData }) {
  const [t, locale] = await Promise.all([getTranslations("play"), getLocale()]);
  const href = `/play/challenges/${challenge.slug}`;
  const cta =
    challenge.ownStatus === "APPROVED"
      ? t("card.view")
      : challenge.ownStatus === "PENDING"
        ? t("card.pending")
        : challenge.state === "active"
          ? challenge.validationMethod === "QUIZ"
            ? t("card.startQuiz")
            : t("card.participate")
          : t("card.view");

  return (
    <article className="border-border bg-surface flex h-full flex-col overflow-hidden rounded-lg border shadow-xs">
      {challenge.coverUrl ? (
        <div className="bg-surface-muted aspect-[16/7] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media */}
          <img src={challenge.coverUrl} alt="" className="size-full object-cover" />
        </div>
      ) : null}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-primary inline-flex items-center gap-1 font-medium">
            <PlayIcon name={challenge.category.icon} className="size-4" />
            {challenge.category.name}
          </span>
          <Badge variant={STATE_VARIANT[challenge.state]}>
            {t(`state.${challenge.state}`)}
          </Badge>
          {challenge.scope === "DEPARTMENT" ? (
            <Badge variant="info">{t("card.team")}</Badge>
          ) : null}
        </div>
        <div className="space-y-1">
          <h3 className="leading-snug font-semibold">
            <Link href={href} className="hover:text-primary">
              {challenge.title}
            </Link>
          </h3>
          <p className="text-muted-foreground line-clamp-3 text-sm">
            {challenge.description}
          </p>
        </div>
        <dl className="text-muted-foreground mt-auto flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <div className="text-foreground font-semibold">
            <dt className="sr-only">{t("card.reward")}</dt>
            <dd>+{challenge.xp} XP</dd>
          </div>
          {challenge.endsAt ? (
            <div className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" aria-hidden="true" />
              <dt className="sr-only">{t("card.deadline")}</dt>
              <dd>{t("card.until", { date: formatDate(challenge.endsAt, locale) })}</dd>
            </div>
          ) : null}
          <div className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden="true" />
            <dt className="sr-only">{t("card.participants")}</dt>
            <dd>
              {challenge.maxParticipants
                ? t("card.placesOf", {
                    count: challenge.participants,
                    max: challenge.maxParticipants,
                  })
                : t("card.participantCount", { count: challenge.participants })}
            </dd>
          </div>
        </dl>
        <div className="flex items-center justify-between gap-2">
          {challenge.ownStatus ? (
            <Badge variant={OWN_VARIANT[challenge.ownStatus]}>
              {t(`participation.${challenge.ownStatus}`)}
            </Badge>
          ) : (
            <span />
          )}
          <Link
            href={href}
            className={cn(
              buttonVariants({
                variant:
                  challenge.state === "active" && !challenge.ownStatus
                    ? "accent"
                    : "secondary",
                size: "sm",
              }),
            )}
          >
            {cta}
          </Link>
        </div>
      </div>
    </article>
  );
}
