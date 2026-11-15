import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlayIcon } from "@/components/play/play-icon";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import {
  listAchievements,
  listCategories,
  listLevels,
  listScoringRules,
} from "@/modules/play/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("rules") };
}

export default async function RulesPage() {
  const user = await requirePermission("play:view");
  const [t, levels, rules, categories, badges] = await Promise.all([
    getTranslations("play"),
    listLevels(),
    listScoringRules(),
    listCategories(),
    listAchievements(user.id),
  ]);

  return (
    <div className="space-y-6">
      <Alert variant="info" title={t("rules.principleTitle")}>
        {t("rules.principle")}
      </Alert>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("rules.howTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="text-muted-foreground list-decimal space-y-2 pl-5 text-sm">
              <li>{t("rules.how1")}</li>
              <li>{t("rules.how2")}</li>
              <li>{t("rules.how3")}</li>
              <li>{t("rules.how4")}</li>
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("rules.scoringTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-border divide-y text-sm">
              {rules.map((rule) => (
                <li key={rule.id} className="flex justify-between gap-3 py-2">
                  <span>{rule.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {rule.xp} XP
                  </span>
                </li>
              ))}
              <li className="flex justify-between gap-3 py-2">
                <span>{t("rules.special")}</span>
                <span className="text-muted-foreground shrink-0">
                  {t("rules.configurable")}
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("rules.levelsTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-border divide-y text-sm">
              {levels.map((level) => (
                <li key={level.id} className="flex items-center gap-3 py-2">
                  <PlayIcon name={level.icon} className="text-primary size-4" />
                  <span className="flex-1">
                    {level.displayOrder}. {level.name}
                  </span>
                  <span className="tabular-nums">{level.minimumXp} XP</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("rules.categoriesTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {categories.map((category) => (
                <li key={category.id} className="flex gap-3">
                  <PlayIcon
                    name={category.icon}
                    className="text-primary mt-0.5 size-4 shrink-0"
                  />
                  <span>
                    <span className="block font-medium">{category.name}</span>
                    {category.description ? (
                      <span className="text-muted-foreground block text-xs">
                        {category.description}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("rules.badgesTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 sm:grid-cols-2">
            {badges.map((badge) => (
              <li key={badge.id} className="flex gap-3 text-sm">
                <PlayIcon
                  name={badge.icon}
                  className="text-primary mt-0.5 size-4 shrink-0"
                />
                <span>
                  <span className="block font-medium">{badge.name}</span>
                  <span className="text-muted-foreground block text-xs">
                    {t(`criteria.${badge.criterion}`, {
                      count: badge.threshold,
                      category: badge.category?.name ?? "",
                    })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <section className="text-muted-foreground flex gap-3 text-sm">
        <ShieldCheck className="text-primary size-5 shrink-0" aria-hidden="true" />
        <p>{t("rules.fairness")}</p>
      </section>
    </div>
  );
}
