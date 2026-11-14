import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { isStorageConfigured } from "@/lib/storage";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions } from "@/modules/directory/queries";
import { listFolders } from "@/modules/documents/queries";
import { DocumentForm } from "../document-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("documents");
  return { title: t("upload") };
}

export default async function NewDocumentPage() {
  const user = await requirePermission("documents:upload");
  const [t, folders, departments] = await Promise.all([
    getTranslations("documents"),
    listFolders(),
    listDepartmentOptions(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("upload")} description={t("uploadDescription")} />
      <DocumentForm
        values={{
          title: "",
          description: "",
          folderId: null,
          departmentId: user.department?.id ?? null,
          tags: "",
          requiresAcknowledge: false,
          isSensitive: false,
          effectiveDate: "",
          reviewDate: "",
          accessMode: "all",
          accessDepartmentIds: [],
          accessRoleKeys: [],
        }}
        folders={folders}
        departments={departments}
        roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
        storageConfigured={isStorageConfigured()}
      />
    </div>
  );
}
