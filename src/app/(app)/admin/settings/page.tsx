import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import {
  BIRTHDAY_PERIODS,
  MAX_BIRTHDAY_TIMES,
  getAllBooleanSettings,
  getBirthdaySettings,
} from "@/modules/settings/service";
import { BirthdaySettingsForm } from "./birthday-settings-form";
import { SettingsForm } from "./settings-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.settings");
  return { title: t("title") };
}

export default async function AdminSettingsPage() {
  await requirePermission("admin:settings");
  const [t, values, birthday] = await Promise.all([
    getTranslations("admin.settings"),
    getAllBooleanSettings(),
    getBirthdaySettings(),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <Card>
        <CardContent className="pt-5">
          <SettingsForm values={values} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("birthday.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <BirthdaySettingsForm
            values={birthday}
            periods={BIRTHDAY_PERIODS}
            maxTimes={MAX_BIRTHDAY_TIMES}
          />
        </CardContent>
      </Card>
    </div>
  );
}
