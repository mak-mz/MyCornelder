import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { saveNotificationPreferencesAction } from "@/modules/notifications/actions";
import {
  PREFERENCE_GROUPS,
  type PreferenceGroup,
  effectivePreferences,
} from "@/modules/notifications/preferences";
import { listPreferences } from "@/modules/notifications/queries";

interface SettingsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notifications.settings");
  return { title: t("title") };
}

/** Each employee chooses which in-app notifications they receive. */
export default async function NotificationSettingsPage({
  searchParams,
}: SettingsPageProps) {
  const user = await requireUser();
  const [t, tn, saved, params] = await Promise.all([
    getTranslations("notifications.settings"),
    getTranslations("notifications"),
    listPreferences(user.id),
    searchParams,
  ]);
  const current = effectivePreferences(saved);
  const groups = Object.entries(PREFERENCE_GROUPS) as [
    PreferenceGroup,
    (typeof PREFERENCE_GROUPS)[PreferenceGroup],
  ][];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href="/notifications"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tn("title")}
      </Link>
      <PageHeader title={t("title")} description={t("description")} />
      {params.saved ? (
        <Alert variant="success" role="status">
          {t("saved")}
        </Alert>
      ) : null}
      <form action={saveNotificationPreferencesAction} className="space-y-6">
        {groups.map(([group, types]) => (
          <Card key={group}>
            <CardHeader>
              <CardTitle>{t(`groups.${group}`)}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-border divide-y">
                {types.map((type) => (
                  <li key={type} className="py-2.5 first:pt-0 last:pb-0">
                    <label className="flex items-start gap-3 text-sm">
                      <input
                        type="checkbox"
                        name={type}
                        defaultChecked={current[type]}
                        className="accent-primary mt-0.5 size-4"
                      />
                      <span>
                        <span className="font-medium">{t(`types.${type}.label`)}</span>
                        <span className="text-muted-foreground block text-xs">
                          {t(`types.${type}.hint`)}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
        <p className="text-muted-foreground text-xs">{t("alwaysOn")}</p>
        <div className="flex justify-end">
          <Button type="submit">{t("save")}</Button>
        </div>
      </form>
    </div>
  );
}
