import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GroupForm } from "@/components/pulse/group-form";
import { requirePermission } from "@/lib/auth/principal";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.groupForm");
  return { title: t("newTitle") };
}

/** Authorised employees create a community and become its administrator. */
export default async function NewCommunityPage() {
  await requirePermission("pulse:groups_create");
  const t = await getTranslations("pulse.groupForm");
  return (
    <section aria-labelledby="new-community" className="space-y-4">
      <div className="space-y-1">
        <h2 id="new-community" className="text-lg font-semibold">
          {t("newTitle")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("newIntro")}</p>
      </div>
      <GroupForm />
    </section>
  );
}
