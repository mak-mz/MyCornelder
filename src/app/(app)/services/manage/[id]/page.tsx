import { TranslationPanel } from "@/components/translations/translation-panel";
import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions } from "@/modules/directory/queries";
import { deleteServiceAction } from "@/modules/services/actions";
import { getServiceForEdit, listServiceCategories } from "@/modules/services/queries";
import { ServiceForm } from "../service-form";

interface EditServicePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: EditServicePageProps): Promise<Metadata> {
  const { id } = await params;
  const service = await getServiceForEdit(id);
  return { title: service?.title ?? "" };
}

export default async function EditServicePage({ params }: EditServicePageProps) {
  const { id } = await params;
  await requirePermission("services:manage");
  const service = await getServiceForEdit(id);
  if (!service) notFound();

  const [t, categories, departments] = await Promise.all([
    getTranslations("services"),
    listServiceCategories(),
    listDepartmentOptions(),
  ]);
  const first = service.visibility[0];
  const mode = !first ? "all" : first.type === "DEPARTMENT" ? "department" : "role";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={service.title}
        actions={
          <form action={deleteServiceAction.bind(null, service.id)}>
            <Button type="submit" variant="danger">
              <Trash2 aria-hidden="true" />
              {t("delete")}
            </Button>
          </form>
        }
      />
      <ServiceForm
        values={{
          id: service.id,
          title: service.title,
          description: service.description ?? "",
          icon: service.icon ?? "link",
          url: service.url,
          isExternal: service.isExternal,
          categoryId: service.categoryId,
          sortOrder: service.sortOrder,
          isActive: service.isActive,
          audience: {
            mode,
            departmentIds: service.visibility.flatMap((rule) =>
              rule.departmentId ? [rule.departmentId] : [],
            ),
            locationIds: [],
            roleKeys: service.visibility.flatMap((rule) =>
              rule.roleKey ? [rule.roleKey] : [],
            ),
          },
        }}
        categories={categories}
        departments={departments}
        roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
      />
      <TranslationPanel type="service" id={service.id} />
    </div>
  );
}
