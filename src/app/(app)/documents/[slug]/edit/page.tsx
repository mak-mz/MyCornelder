import { TranslationPanel } from "@/components/translations/translation-panel";
import { Archive, ArchiveRestore } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { isStorageConfigured } from "@/lib/storage";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions } from "@/modules/directory/queries";
import { setArchivedAction } from "@/modules/documents/actions";
import { getDocumentForManage, listFolders } from "@/modules/documents/queries";
import { DocumentForm } from "../../manage/document-form";
import { VersionForm } from "../../manage/version-form";

interface EditDocumentPageProps {
  params: Promise<{ slug: string }>;
}

function toDateInput(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export async function generateMetadata({
  params,
}: EditDocumentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const document = await getDocumentForManage(slug);
  return { title: document?.title ?? "" };
}

export default async function EditDocumentPage({ params }: EditDocumentPageProps) {
  const { slug } = await params;
  await requirePermission("documents:manage");
  const document = await getDocumentForManage(slug);
  if (!document) notFound();

  const [t, folders, departments] = await Promise.all([
    getTranslations("documents"),
    listFolders(),
    listDepartmentOptions(),
  ]);
  const first = document.accessRules[0];
  const accessMode = !first ? "all" : first.type === "DEPARTMENT" ? "department" : "role";
  const storageConfigured = isStorageConfigured();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={document.title}
        description={t("editDescription")}
        actions={
          <form action={setArchivedAction.bind(null, document.id, !document.archivedAt)}>
            <Button type="submit" variant={document.archivedAt ? "secondary" : "danger"}>
              {document.archivedAt ? (
                <ArchiveRestore aria-hidden="true" />
              ) : (
                <Archive aria-hidden="true" />
              )}
              {document.archivedAt ? t("unarchive") : t("archive")}
            </Button>
          </form>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <DocumentForm
          values={{
            id: document.id,
            slug: document.slug,
            title: document.title,
            description: document.description ?? "",
            folderId: document.folderId,
            departmentId: document.departmentId,
            tags: document.tags.map(({ tag }) => tag.name).join(", "),
            requiresAcknowledge: document.requiresAcknowledge,
            isSensitive: document.isSensitive,
            effectiveDate: toDateInput(document.effectiveDate),
            reviewDate: toDateInput(document.reviewDate),
            accessMode,
            accessDepartmentIds: document.accessRules.flatMap((rule) =>
              rule.departmentId ? [rule.departmentId] : [],
            ),
            accessRoleKeys: document.accessRules.flatMap((rule) =>
              rule.roleKey ? [rule.roleKey] : [],
            ),
          }}
          folders={folders}
          departments={departments}
          roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
          storageConfigured={storageConfigured}
        />
        <Card className="self-start">
          <CardHeader>
            <CardTitle>{t("newVersion")}</CardTitle>
          </CardHeader>
          <CardContent>
            <VersionForm documentId={document.id} storageConfigured={storageConfigured} />
          </CardContent>
        </Card>
      </div>
      <TranslationPanel type="document" id={document.id} />
    </div>
  );
}
