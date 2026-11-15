import { Award, CalendarDays, CheckCircle2, Hash, Swords } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ActivityFeed } from "@/components/play/activity-feed";
import { ChallengeCard } from "@/components/play/challenge-card";
import { PlayIcon } from "@/components/play/play-icon";
import { ProgressBar } from "@/components/play/progress-bar";
import { StatTile } from "@/components/play/stat-tile";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import {
  activityFeed,
  featuredChallenges,
  getProfileSummary,
  recentXpEntries,
} from "@/modules/play/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("overview") };
}

export default async function PlayOverviewPage() {
  const user = await requirePermission("play:view");
  const [t, locale, summary, recent, feed, featured] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    getProfileSummary(user.id),
    recentXpEntries(user.id, 5),
    activityFeed(user.id, 8),
    featuredChallenges(user.id, 4),
  ]);
  if (!summary) return null;
  const { level } = summary;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="play-profile"
        className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
      >
        <Card>
          <CardContent className="flex items-center gap-4 pt-5">
            <Avatar name={summary.displayName} src={summary.photoUrl} size="lg" />
            <div className="min-w-0 space-y-1">
              <h2 id="play-profile" className="truncate text-lg font-semibold">
                {summary.displayName}
              </h2>
              {summary.department ? (
                <p className="text-muted-foreground truncate text-sm">
                  {summary.department}
                </p>
              ) : null}
              <p className="text-primary inline-flex items-center gap-1.5 text-sm font-medium">
                <PlayIcon name={level.current.icon} className="size-4" />
                {t("overview.level", { name: level.current.name })}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p>
                <span className="text-3xl font-semibold tabular-nums">
                  {summary.totalXp}
                </span>{" "}
                <span className="text-muted-foreground text-sm">
                  {t("overview.totalXp")}
                </span>
              </p>
              <p className="text-muted-foreground text-sm">
                {t("overview.monthXp", { xp: summary.monthXp })}
              </p>
            </div>
            <ProgressBar
              value={level.percent}
              label={t("overview.progressLabel")}
              tone="accent"
            />
            <p className="text-muted-foreground text-sm">
              {level.next
                ? t("overview.toNext", { xp: level.remaining, name: level.next.name })
                : t("overview.topLevel")}
            </p>
          </CardContent>
        </Card>
      </section>

      <section
        aria-label={t("overview.statsLabel")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <StatTile
          icon={Hash}
          label={t("overview.position")}
          value={summary.position ? `${summary.position}.º` : "—"}
        />
        <StatTile
          icon={CheckCircle2}
          label={t("overview.completed")}
          value={summary.completedChallenges}
        />
        <StatTile icon={Award} label={t("overview.badges")} value={summary.badges} />
        <StatTile
          icon={CalendarDays}
          label={t("overview.thisMonth")}
          value={`${summary.monthXp} XP`}
        />
      </section>

      <section aria-labelledby="play-featured" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="play-featured" className="text-lg font-semibold">
            {t("overview.featured")}
          </h2>
          <Link
            href="/play/challenges"
            className={buttonVariants({ variant: "link", size: "sm" })}
          >
            {t("overview.allChallenges")}
          </Link>
        </div>
        {featured.length === 0 ? (
          <EmptyState
            icon={Swords}
            title={t("overview.noChallenges")}
            description={t("overview.noChallengesHint")}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {featured.map((challenge) => (
              <ChallengeCard key={challenge.id} challenge={challenge} />
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("overview.activity")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityFeed items={feed} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{t("overview.recentXp")}</CardTitle>
            <Link
              href="/play/progress"
              className={buttonVariants({ variant: "link", size: "sm" })}
            >
              {t("overview.history")}
            </Link>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("overview.noXp")}</p>
            ) : (
              <ul className="divide-border divide-y text-sm">
                {recent.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate">
                        {entry.challenge?.title ?? entry.description}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {t(`source.${entry.source}`)} ·{" "}
                        {formatDate(entry.createdAt, locale)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${entry.points > 0 ? "text-success" : "text-danger"}`}
                    >
                      {entry.points > 0 ? `+${entry.points}` : entry.points} XP
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
