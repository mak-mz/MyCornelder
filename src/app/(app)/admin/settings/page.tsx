import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { getAllBooleanSettings } from "@/modules/settings/service";
import { SettingsForm } from "./settings-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.settings");
  return { title: t("title") };
}

export default async function AdminSettingsPage() {
  await requirePermission("admin:settings");
  const [t, values] = await Promise.all([
    getTranslations("admin.settings"),
    getAllBooleanSettings(),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <Card>
        <CardContent className="pt-5">
          <SettingsForm values={values} />
        </CardContent>
      </Card>
    </div>
  );
}
