import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DailyCapsForm } from "@/components/pulse/admin/daily-caps-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { getDailyCaps } from "@/modules/play/activity";
import { ACTIVITY_RULE_KEYS } from "@/modules/play/activity-rules";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulseAdmin.tabs");
  return { title: t("points") };
}

/**
 * CdM Pulse participation points. The point values themselves are CdM Play
 * scoring rules (one ledger, one place to edit them); here administrators
 * set how often a day each activity may earn them.
 */
export default async function PulsePointsPage() {
  await requirePermission("play:manage");
  const [t, caps, rules] = await Promise.all([
    getTranslations("pulseAdmin.points"),
    getDailyCaps(),
    db.playScoringRule.findMany({
      where: { key: { in: [...ACTIVITY_RULE_KEYS] } },
      select: { key: true, name: true, xp: true, isActive: true },
    }),
  ]);
  const byKey = new Map(rules.map((rule) => [rule.key, rule]));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground text-sm">{t("description")}</p>
          <DailyCapsForm
            rules={ACTIVITY_RULE_KEYS.map((key) => {
              const rule = byKey.get(key);
              return {
                key,
                name: rule?.name ?? key,
                points: rule && rule.isActive ? rule.xp : null,
                cap: caps[key],
              };
            })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("elsewhereTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>
              <Link href="/play/admin/rules" className="text-primary hover:underline">
                {t("links.rules")}
              </Link>
            </li>
            <li>
              <Link href="/play/admin/settings" className="text-primary hover:underline">
                {t("links.leaderboard")}
              </Link>
            </li>
            <li>
              <Link href="/play/admin/points" className="text-primary hover:underline">
                {t("links.ledger")}
              </Link>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
