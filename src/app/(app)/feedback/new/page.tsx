import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { listFeedbackCategories } from "@/modules/feedback/queries";
import { isAnonymousFeedbackAllowed } from "@/modules/feedback/settings";
import { FeedbackForm } from "./feedback-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("feedback");
  return { title: t("new") };
}

export default async function NewFeedbackPage() {
  await requirePermission("feedback:submit");
  const [t, categories, anonymousAllowed] = await Promise.all([
    getTranslations("feedback"),
    listFeedbackCategories(),
    isAnonymousFeedbackAllowed(),
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("new")} description={t("newDescription")} />
      <FeedbackForm categories={categories} anonymousAllowed={anonymousAllowed} />
    </div>
  );
}
