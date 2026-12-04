import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ScanCountsTable, ScanGroupsTable } from "@/components/cards/scan-counts";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { scanAnalytics } from "@/modules/cards/scan-queries";
import { getBooleanSetting } from "@/modules/settings/service";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("adminCards.analytics");
  return { title: t("title") };
}

/** How often cards are opened, per source, template and department (phase 9). */
export default async function CardScanAnalyticsPage() {
  await requirePermission("cards:view_analytics");
  const [t, analytics, counting] = await Promise.all([
    getTranslations("adminCards.analytics"),
    scanAnalytics(),
    getBooleanSetting("cards.scanAnalytics"),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader title={t("title")} description={t("description")} />
      {counting ? null : <Alert variant="info">{t("off")}</Alert>}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("totals")}</h2>
        <ScanCountsTable counts={analytics} />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("byTemplate")}</h2>
        <ScanGroupsTable
          heading={t("template")}
          emptyName={t("template")}
          groups={analytics.byTemplate}
        />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("byDepartment")}</h2>
        <ScanGroupsTable
          heading={t("department")}
          emptyName={t("noDepartment")}
          groups={analytics.byDepartment}
        />
      </section>
    </div>
  );
}
