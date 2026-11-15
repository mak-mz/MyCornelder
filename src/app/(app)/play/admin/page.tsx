import { CheckCircle2, ClipboardCheck, Flag, Swords, Users, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { StatTile } from "@/components/play/stat-tile";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { adminDashboard } from "@/modules/play/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminDashboard") };
}

function Bar({
  label,
  value,
  max,
  suffix,
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
}) {
  const width = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <li className="space-y-1">
      <div className="flex justify-between gap-3 text-sm">
        <span className="truncate">{label}</span>
        <span className="shrink-0 tabular-nums">
          {value}
          {suffix ?? ""}
        </span>
      </div>
      <div
        className="bg-surface-muted h-2 overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <div className="bg-primary h-full rounded-full" style={{ width: `${width}%` }} />
      </div>
    </li>
  );
}

export default async function PlayAdminDashboard() {
  const user = await requireUser();
  if (!can(user.principal, "play:manage")) redirect("/play/admin/submissions");
  const [t, stats] = await Promise.all([
    getTranslations("play.admin.dashboard"),
    adminDashboard(),
  ]);
  const maxDepartment = Math.max(0, ...stats.byDepartment.map((row) => row.completions));
  const maxTrend = Math.max(0, ...stats.trend.map((row) => row.xp));

  return (
    <div className="space-y-6">
      <section
        aria-label={t("statsLabel")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6"
      >
        <StatTile icon={Users} label={t("participants")} value={stats.participants} />
        <StatTile icon={Swords} label={t("active")} value={stats.activeChallenges} />
        <StatTile icon={Flag} label={t("finished")} value={stats.finishedChallenges} />
        <StatTile
          icon={CheckCircle2}
          label={t("completions")}
          value={stats.completions}
        />
        <StatTile icon={ClipboardCheck} label={t("pending")} value={stats.pending} />
        <StatTile icon={Zap} label={t("totalXp")} value={stats.totalXp} />
      </section>

      <div className="flex flex-wrap gap-2">
        <Link
          href="/play/admin/challenges/new"
          className={buttonVariants({ variant: "accent" })}
        >
          {t("newChallenge")}
        </Link>
        <Link
          href="/play/admin/submissions"
          className={buttonVariants({ variant: "secondary" })}
        >
          {t("review", { count: stats.pending })}
        </Link>
        <Link
          href="/play/admin/reports"
          className={buttonVariants({ variant: "secondary" })}
        >
          {t("reports")}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t("popular")}</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.popular.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noData")}</p>
            ) : (
              <ol className="space-y-3">
                {stats.popular.map((row) => (
                  <Bar
                    key={row.challengeId}
                    label={row.title}
                    value={row.participants}
                    max={stats.popular[0]?.participants ?? 0}
                  />
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("byDepartment")}</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.byDepartment.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noData")}</p>
            ) : (
              <ul className="space-y-3">
                {stats.byDepartment.map((row) => (
                  <Bar
                    key={row.name ?? "none"}
                    label={row.name ?? t("noDepartment")}
                    value={row.completions}
                    max={maxDepartment}
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("trend")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {stats.trend.map((row) => (
                <Bar
                  key={row.month}
                  label={t("trendRow", {
                    month: row.month,
                    people: row.activeEmployees,
                    completions: row.completions,
                  })}
                  value={row.xp}
                  max={maxTrend}
                  suffix=" XP"
                />
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
