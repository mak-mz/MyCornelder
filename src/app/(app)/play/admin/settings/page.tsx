import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { requirePermission } from "@/lib/auth/principal";
import {
  publishRankingAction,
  savePlaySettingsAction,
} from "@/modules/play/admin-actions";
import { listRankingPublications } from "@/modules/play/admin-queries";
import { monthKeyRange, recentMonthKeys } from "@/modules/play/ranking";
import { getPlaySettings } from "@/modules/play/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminSettings") };
}

/** How many finished months may still be published. */
const PUBLISHABLE_MONTHS = 3;

export default async function PlaySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  await requirePermission("play:manage");
  const { notice, error } = await searchParams;
  const [t, format, settings, publications] = await Promise.all([
    getTranslations("play"),
    getFormatter(),
    getPlaySettings(),
    listRankingPublications(),
  ]);
  const published = new Set(publications.map((row) => row.period));
  // The last finished months (the current one is excluded) not yet published.
  const candidates = recentMonthKeys(new Date(), PUBLISHABLE_MONTHS + 1)
    .slice(0, PUBLISHABLE_MONTHS)
    .reverse()
    .filter((month) => !published.has(month));
  const label = (month: string) => {
    const from = monthKeyRange(month)?.from;
    return from
      ? format.dateTime(from, {
          month: "long",
          year: "numeric",
          timeZone: "Africa/Maputo",
        })
      : month;
  };
  const errorKey = error ? `errors.${error}` : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("admin.settings.visibility")}</CardTitle>
        </CardHeader>
        <CardContent>
          <PlayActionForm
            action={savePlaySettingsAction}
            submitLabel={t("admin.save")}
            successMessage={t("admin.notices.saved")}
          >
            <Checkbox
              id="setting-individual"
              name="individualLeaderboard"
              defaultChecked={settings.individualLeaderboard}
              label={t("admin.settings.individual")}
              description={t("admin.settings.individualHint")}
            />
            <Checkbox
              id="setting-departments"
              name="departmentLeaderboard"
              defaultChecked={settings.departmentLeaderboard}
              label={t("admin.settings.departments")}
              description={t("admin.settings.departmentsHint")}
            />
          </PlayActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.settings.ranking")}</CardTitle>
          <p className="text-muted-foreground text-sm">
            {t("admin.settings.rankingHint")}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {notice === "published" ? (
            <Alert variant="success">{t("admin.notices.published")}</Alert>
          ) : null}
          {errorKey ? (
            <Alert variant="danger">
              {t.has(errorKey) ? t(errorKey) : t("errors.generic")}
            </Alert>
          ) : null}
          {candidates.length > 0 ? (
            <form action={publishRankingAction} className="flex flex-wrap gap-2">
              <Select
                name="period"
                aria-label={t("admin.settings.month")}
                className="w-auto min-w-48"
              >
                {candidates.map((month) => (
                  <option key={month} value={month}>
                    {label(month)}
                  </option>
                ))}
              </Select>
              <Button type="submit" variant="accent">
                {t("admin.settings.publish")}
              </Button>
            </form>
          ) : (
            <p className="text-muted-foreground text-sm">
              {t("admin.settings.allPublished")}
            </p>
          )}
          {publications.length > 0 ? (
            <div>
              <h3 className="mb-1 text-sm font-semibold">
                {t("admin.settings.publishedList")}
              </h3>
              <ul className="text-muted-foreground space-y-0.5 text-sm">
                {publications.map((row) => (
                  <li key={row.period}>{label(row.period)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
