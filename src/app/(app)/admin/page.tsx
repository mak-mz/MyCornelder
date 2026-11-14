import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/auth/principal";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("admin") };
}

export default async function AdminPage() {
  await requirePermission("admin:access");
  const tNav = await getTranslations("nav");
  const tCommon = await getTranslations("common");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{tNav("admin")}</h1>
      <EmptyState
        icon={ShieldCheck}
        title={tCommon("comingSoon")}
        description={tCommon("comingSoonDescription")}
      />
    </div>
  );
}
