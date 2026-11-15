import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { saveChallengeAction } from "@/modules/play/admin-actions";
import { listCategories, listScoringRules } from "@/modules/play/queries";
import { ChallengeFields } from "../challenge-fields";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.admin.challenges");
  return { title: t("new") };
}

/** Next full hour: a sensible default start for a new challenge. */
function nextHour(): Date {
  const date = new Date(Date.now() + 3_600_000);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours());
}

export default async function NewChallengePage() {
  await requirePermission("play:manage");
  const [t, categories, rules] = await Promise.all([
    getTranslations("play.admin.challenges"),
    listCategories(),
    listScoringRules(),
  ]);

  return (
    <Card className="mx-auto max-w-3xl">
      <CardHeader>
        <CardTitle>{t("new")}</CardTitle>
      </CardHeader>
      <CardContent>
        <PlayActionForm action={saveChallengeAction} submitLabel={t("createDraft")}>
          <ChallengeFields
            categories={categories}
            rules={rules}
            values={{
              title: "",
              description: "",
              instructions: null,
              requirements: null,
              categoryId: categories[0]?.id ?? "",
              type: "PARTICIPATION",
              scope: "INDIVIDUAL",
              validationMethod: "APPROVAL",
              scoringRuleId: null,
              xpReward: 100,
              startsAt: nextHour(),
              endsAt: null,
              maxParticipants: null,
              passingScore: 70,
              maxAttempts: 3,
              coverMediaId: null,
              isFeatured: false,
            }}
          />
        </PlayActionForm>
      </CardContent>
    </Card>
  );
}
