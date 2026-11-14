import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions } from "@/modules/directory/queries";
import { listServiceCategories } from "@/modules/services/queries";
import { ServiceForm } from "../service-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("services");
  return { title: t("newService") };
}

export default async function NewServicePage() {
  await requirePermission("services:manage");
  const [t, categories, departments] = await Promise.all([
    getTranslations("services"),
    listServiceCategories(),
    listDepartmentOptions(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("newService")} />
      <ServiceForm
        values={{
          title: "",
          description: "",
          icon: "link",
          url: "",
          isExternal: true,
          categoryId: null,
          sortOrder: 0,
          isActive: true,
          audience: { mode: "all", departmentIds: [], locationIds: [], roleKeys: [] },
        }}
        categories={categories}
        departments={departments}
        roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
      />
    </div>
  );
}
