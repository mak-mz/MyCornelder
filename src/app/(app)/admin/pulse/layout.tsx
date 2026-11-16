import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SectionNav } from "@/components/layout/section-nav";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { pulseAdminTabs } from "@/modules/pulse/admin-access";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulseAdmin");
  return { title: { template: `%s · ${t("title")}`, default: t("title") } };
}

/** CdM Pulse administration: moderation, communities, statistics, points. */
export default async function PulseAdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const tabs = pulseAdminTabs(user.principal);
  if (tabs.length === 0) forbidden();
  const t = await getTranslations("pulseAdmin");

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Link href="/pulse" className="text-primary text-sm hover:underline">
            {t("openPulse")}
          </Link>
        }
      />
      <SectionNav
        label={t("tabs.label")}
        links={tabs.map((tab) => ({
          href: tab.href,
          exact: tab.key === "moderation",
          label: t(`tabs.${tab.key}`),
        }))}
      />
      {children}
    </div>
  );
}
