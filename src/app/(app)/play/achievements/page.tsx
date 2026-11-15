import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listAchievements } from "@/modules/play/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("achievements") };
}

export default async function AchievementsPage() {
  const user = await requirePermission("play:view");
  const [t, locale, badges] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    listAchievements(user.id),
  ]);
  const earned = badges.filter((badge) => badge.earnedAt).length;

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground text-sm">
        {t("achievements.summary", { earned, total: badges.length })}
      </p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {badges.map((badge) => {
          const unlocked = Boolean(badge.earnedAt);
          return (
            <li
              key={badge.id}
              className={cn(
                "border-border flex h-full flex-col gap-3 rounded-lg border p-4 shadow-xs",
                unlocked ? "bg-surface" : "bg-surface-muted/50",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={cn(
                    "inline-flex size-12 items-center justify-center rounded-full",
                    unlocked
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface-muted text-muted-foreground",
                  )}
                >
                  <PlayIcon name={badge.icon} className="size-6" />
                </span>
                {!unlocked ? (
                  <Lock
                    className="text-muted-foreground size-4"
                    aria-label={t("achievements.locked")}
                  />
                ) : null}
              </div>
              <div className="space-y-1">
                <h2 className="font-semibold">{badge.name}</h2>
                <p className="text-muted-foreground text-sm">{badge.description}</p>
              </div>
              <dl className="text-muted-foreground mt-auto space-y-0.5 text-xs">
                <div className="flex gap-1">
                  <dt>{t("achievements.category")}:</dt>
                  <dd>{badge.category?.name ?? t("achievements.general")}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>{t("achievements.criteria")}:</dt>
                  <dd>
                    {t(`criteria.${badge.criterion}`, {
                      count: badge.threshold,
                      category: badge.category?.name ?? "",
                    })}
                  </dd>
                </div>
                <div className="flex gap-1">
                  <dt className="sr-only">{t("achievements.status")}</dt>
                  <dd className={unlocked ? "text-success font-medium" : undefined}>
                    {badge.earnedAt
                      ? t("achievements.earnedOn", {
                          date: formatDate(badge.earnedAt, locale),
                        })
                      : t("achievements.notYet")}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
