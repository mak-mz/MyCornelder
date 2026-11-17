import { FileText, UtensilsCrossed } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { MenuWeekTable } from "@/components/meals/menu-week-table";
import { TodayMeal } from "@/components/meals/today-meal";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { toDateInput } from "@/lib/format";
import { maputoToday } from "@/modules/dashboard/queries";
import { dayFor } from "@/modules/meals/menu";
import { type MenuView, getMenuHighlights } from "@/modules/meals/queries";
import { formatWeekRange } from "@/modules/oncall/week";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("menu");
  return { title: t("title") };
}

async function WeekSection({
  menu,
  label,
  today,
}: {
  menu: MenuView;
  label: string;
  today: string;
}) {
  const [t, locale] = await Promise.all([getTranslations("menu"), getLocale()]);
  const range = formatWeekRange(menu.weekStart, menu.weekEnd, locale);
  return (
    <section aria-label={label} className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">{label}</h2>
        <span className="text-muted-foreground text-sm">{range}</span>
        {menu.isFresh ? <Badge variant="warning">{t("new")}</Badge> : null}
      </div>
      {menu.menu && menu.menu.days.length > 0 ? (
        <MenuWeekTable menu={menu.menu} today={today} />
      ) : (
        <div className="border-border bg-surface flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
          <p className="text-muted-foreground text-sm">{t("unread")}</p>
          <a
            href={menu.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("fileAlt", { week: range })}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <FileText aria-hidden="true" />
            {t("openFile")}
          </a>
        </div>
      )}
    </section>
  );
}

export default async function MenuPage() {
  await requireUser();
  const now = new Date();
  const [t, { current, upcoming }] = await Promise.all([
    getTranslations("menu"),
    getMenuHighlights(now),
  ]);
  const today = toDateInput(maputoToday(now));
  const todayDay = dayFor(current?.menu ?? null, today);

  return (
    <div className="space-y-8">
      <PageHeader title={t("title")} description={t("description")} />
      {todayDay ? (
        <TodayMeal day={todayDay} />
      ) : current ? (
        <Alert variant="info">{t("noToday")}</Alert>
      ) : null}
      {!current && !upcoming ? (
        <EmptyState
          icon={UtensilsCrossed}
          title={t("none")}
          description={t("noneHint")}
        />
      ) : null}
      {current ? (
        <WeekSection menu={current} label={t("thisWeek")} today={today} />
      ) : null}
      {upcoming ? (
        <WeekSection menu={upcoming} label={t("nextWeek")} today={today} />
      ) : null}
    </div>
  );
}
