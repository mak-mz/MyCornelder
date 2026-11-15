import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { PlayIcon } from "@/components/play/play-icon";
import { TranslationPanel } from "@/components/translations/translation-panel";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/principal";
import { saveBadgeAction } from "@/modules/play/admin-actions";
import { listBadgesAdmin } from "@/modules/play/admin-queries";
import { BADGE_CRITERIA } from "@/modules/play/badges";
import { PLAY_ICON_KEYS } from "@/modules/play/kinds";
import { listCategories } from "@/modules/play/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminBadges") };
}

export default async function BadgesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; notice?: string }>;
}) {
  await requirePermission("play:manage");
  const { edit, notice } = await searchParams;
  const [t, badges, categories] = await Promise.all([
    getTranslations("play"),
    listBadgesAdmin(),
    listCategories(false),
  ]);
  const editing = badges.find((badge) => badge.id === edit) ?? null;

  return (
    <div className="space-y-4">
      {notice === "saved" ? (
        <Alert variant="success">{t("admin.notices.saved")}</Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <ul className="grid content-start gap-3 sm:grid-cols-2">
          {badges.map((badge) => (
            <li
              key={badge.id}
              className="border-border bg-surface flex gap-3 rounded-lg border p-4"
            >
              <span className="bg-primary text-primary-foreground inline-flex size-10 shrink-0 items-center justify-center rounded-full">
                <PlayIcon name={badge.icon} />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{badge.name}</h2>
                  {!badge.isActive ? <Badge>{t("admin.badges.inactive")}</Badge> : null}
                </div>
                <p className="text-muted-foreground text-sm">{badge.description}</p>
                <p className="text-muted-foreground text-xs">
                  {t(`criteria.${badge.criterion}`, {
                    count: badge.threshold,
                    category: badge.category?.name ?? "",
                  })}
                  {" · "}
                  {t("admin.badges.holders", { count: badge._count.awards })}
                </p>
                <Link
                  href={`/play/admin/badges?edit=${badge.id}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  <Pencil aria-hidden="true" />
                  {t("admin.edit")}
                </Link>
              </div>
            </li>
          ))}
        </ul>
        <div className="space-y-4">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>
                {editing ? t("admin.badges.edit") : t("admin.badges.new")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <PlayActionForm
                action={saveBadgeAction}
                submitLabel={t("admin.save")}
                key={editing?.id ?? "new"}
              >
                {editing ? (
                  <input type="hidden" name="badgeId" value={editing.id} />
                ) : null}
                <FormField id="badge-name" label={t("fields.name")} required>
                  <Input
                    id="badge-name"
                    name="name"
                    defaultValue={editing?.name}
                    maxLength={80}
                    required
                  />
                </FormField>
                <FormField
                  id="badge-description"
                  label={t("fields.description")}
                  required
                >
                  <Textarea
                    id="badge-description"
                    name="description"
                    defaultValue={editing?.description}
                    maxLength={300}
                    rows={2}
                    required
                  />
                </FormField>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField id="badge-icon" label={t("fields.icon")}>
                    <Select
                      id="badge-icon"
                      name="icon"
                      defaultValue={editing?.icon ?? "award"}
                    >
                      {PLAY_ICON_KEYS.map((icon) => (
                        <option key={icon} value={icon}>
                          {icon}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="badge-category" label={t("fields.categoryId")}>
                    <Select
                      id="badge-category"
                      name="categoryId"
                      defaultValue={editing?.categoryId ?? ""}
                    >
                      <option value="">{t("achievements.general")}</option>
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="badge-criterion" label={t("fields.criterion")}>
                    <Select
                      id="badge-criterion"
                      name="criterion"
                      defaultValue={editing?.criterion ?? "TOTAL_COMPLETIONS"}
                    >
                      {BADGE_CRITERIA.map((criterion) => (
                        <option key={criterion} value={criterion}>
                          {t(`criteriaNames.${criterion}`)}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField id="badge-threshold" label={t("fields.threshold")}>
                    <Input
                      id="badge-threshold"
                      name="threshold"
                      type="number"
                      min={1}
                      defaultValue={editing?.threshold ?? 1}
                    />
                  </FormField>
                </div>
                <Checkbox
                  id="badge-active"
                  name="isActive"
                  defaultChecked={editing?.isActive ?? true}
                  label={t("fields.isActive")}
                />
              </PlayActionForm>
              {editing ? (
                <Link
                  href="/play/admin/badges"
                  className={buttonVariants({ variant: "link", size: "sm" })}
                >
                  {t("admin.badges.new")}
                </Link>
              ) : null}
            </CardContent>
          </Card>
          {editing ? <TranslationPanel type="playBadge" id={editing.id} /> : null}
        </div>
      </div>
    </div>
  );
}
