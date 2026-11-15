import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import {
  deleteLevelAction,
  saveLevelAction,
  saveScoringRuleAction,
} from "@/modules/play/admin-actions";
import { PLAY_ICON_KEYS } from "@/modules/play/kinds";
import { listScoringRules } from "@/modules/play/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminRules") };
}

interface LevelRow {
  id?: string;
  name: string;
  minimumXp: number;
  icon: string;
  description: string | null;
}

async function LevelFields({ level }: { level: LevelRow }) {
  const t = await getTranslations("play.fields");
  const prefix = level.id ?? "new";
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px_160px]">
      {level.id ? <input type="hidden" name="levelId" value={level.id} /> : null}
      <Input
        id={`lvl-name-${prefix}`}
        name="name"
        aria-label={t("name")}
        placeholder={t("name")}
        defaultValue={level.name}
        maxLength={60}
        required
      />
      <Input
        id={`lvl-xp-${prefix}`}
        name="minimumXp"
        type="number"
        min={0}
        aria-label={t("minimumXp")}
        placeholder={t("minimumXp")}
        defaultValue={level.minimumXp}
        required
      />
      <Select
        id={`lvl-icon-${prefix}`}
        name="icon"
        aria-label={t("icon")}
        defaultValue={level.icon}
      >
        {PLAY_ICON_KEYS.map((icon) => (
          <option key={icon} value={icon}>
            {icon}
          </option>
        ))}
      </Select>
      <Input
        id={`lvl-desc-${prefix}`}
        name="description"
        aria-label={t("description")}
        placeholder={t("description")}
        defaultValue={level.description ?? ""}
        maxLength={300}
        className="sm:col-span-3"
      />
    </div>
  );
}

export default async function RulesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>;
}) {
  await requirePermission("play:manage");
  const { notice, error } = await searchParams;
  const [t, rules, levels] = await Promise.all([
    getTranslations("play"),
    listScoringRules(false),
    db.playLevel.findMany({ orderBy: { minimumXp: "asc" } }),
  ]);
  const errorKey = error ? `errors.${error}` : null;

  return (
    <div className="space-y-6">
      {notice ? <Alert variant="success">{t("admin.notices.saved")}</Alert> : null}
      {errorKey ? (
        <Alert variant="danger">
          {t.has(errorKey) ? t(errorKey) : t("errors.generic")}
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.rules.scoring")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("admin.rules.scoringHint")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {rules.map((rule) => (
            <PlayActionForm
              key={rule.id}
              action={saveScoringRuleAction}
              submitLabel={t("admin.save")}
              size="sm"
              variant="secondary"
              successMessage={t("admin.notices.saved")}
              className="border-border flex flex-wrap items-center gap-3 space-y-0 border-b pb-3"
            >
              <input type="hidden" name="ruleId" value={rule.id} />
              <Input
                name="name"
                defaultValue={rule.name}
                aria-label={t("fields.name")}
                maxLength={120}
                required
                className="min-w-0 flex-1 basis-64"
              />
              <Input
                name="xp"
                type="number"
                min={0}
                max={10000}
                defaultValue={rule.xp}
                aria-label="XP"
                required
                className="w-28"
              />
              <Checkbox
                id={`rule-active-${rule.id}`}
                name="isActive"
                defaultChecked={rule.isActive}
                label={t("fields.isActive")}
              />
            </PlayActionForm>
          ))}
          <h3 className="pt-2 text-sm font-semibold">{t("admin.rules.newRule")}</h3>
          <PlayActionForm
            action={saveScoringRuleAction}
            submitLabel={t("admin.add")}
            size="sm"
            successMessage={t("admin.notices.saved")}
            className="flex flex-wrap items-center gap-3 space-y-0"
          >
            <Input
              name="name"
              aria-label={t("fields.name")}
              placeholder={t("fields.name")}
              maxLength={120}
              required
              className="min-w-0 flex-1 basis-64"
            />
            <Input
              name="xp"
              type="number"
              min={0}
              max={10000}
              defaultValue={100}
              aria-label="XP"
              required
              className="w-28"
            />
            <input type="hidden" name="isActive" value="on" />
          </PlayActionForm>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("admin.rules.levels")}</CardTitle>
          <p className="text-muted-foreground text-sm">{t("admin.rules.levelsHint")}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {levels.map((level) => (
            <div key={level.id} className="border-border space-y-2 border-b pb-4">
              <PlayActionForm
                action={saveLevelAction}
                submitLabel={t("admin.save")}
                size="sm"
                variant="secondary"
                successMessage={t("admin.notices.saved")}
              >
                <p className="text-sm font-medium">
                  {t("admin.rules.levelN", { n: level.displayOrder })}
                </p>
                <LevelFields level={level} />
              </PlayActionForm>
              {level.minimumXp > 0 ? (
                <form action={deleteLevelAction.bind(null, level.id)}>
                  <Button type="submit" variant="ghost" size="sm" className="text-danger">
                    <Trash2 aria-hidden="true" />
                    {t("admin.rules.deleteLevel")}
                  </Button>
                </form>
              ) : null}
            </div>
          ))}
          <h3 className="text-sm font-semibold">{t("admin.rules.newLevel")}</h3>
          <PlayActionForm
            action={saveLevelAction}
            submitLabel={t("admin.add")}
            size="sm"
            successMessage={t("admin.notices.saved")}
          >
            <LevelFields
              level={{
                name: "",
                minimumXp: (levels.at(-1)?.minimumXp ?? 0) + 1000,
                icon: "star",
                description: null,
              }}
            />
          </PlayActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
