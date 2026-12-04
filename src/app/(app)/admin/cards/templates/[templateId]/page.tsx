import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArchiveTemplateButton } from "@/components/cards/templates/archive-template-button";
import { TemplateDesigner } from "@/components/cards/templates/template-designer";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import type { Locale } from "@/i18n/request";
import { requirePermission } from "@/lib/auth/principal";
import { listFilterOptions } from "@/modules/cards/admin-queries";
import { draftFromRecord } from "@/modules/cards/template-designer";
import { findTemplate } from "@/modules/cards/template-queries";

/**
 * Saving here updates the wallet passes of every card it reaches, after the
 * response: room for a large batch.
 */
export const maxDuration = 60;

type Params = Promise<{ templateId: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  await requirePermission("cards:manage_templates");
  const { templateId } = await params;
  const [t, template] = await Promise.all([
    getTranslations("adminCards.templates.designer"),
    findTemplate(templateId),
  ]);
  return { title: t("title", { name: template?.name ?? "—" }) };
}

export default async function TemplateDesignerPage({ params }: { params: Params }) {
  await requirePermission("cards:manage_templates");
  const { templateId } = await params;
  const [template, options, t, locale] = await Promise.all([
    findTemplate(templateId),
    listFilterOptions(),
    getTranslations("adminCards.templates"),
    getLocale(),
  ]);
  if (!template) notFound();
  const { draft, repaired } = draftFromRecord(template);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/cards/templates"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("designer.back")}
      </Link>
      <PageHeader
        title={t("designer.title", { name: template.name })}
        description={`${t("designer.cards", { count: template._count.cards })} ${t("designer.liveNote")}`}
        actions={
          template.isDefault ? null : (
            <ArchiveTemplateButton
              templateId={template.id}
              name={template.name}
              archived={template.archivedAt !== null}
            />
          )
        }
      />
      {template.archivedAt ? (
        <Alert variant="info">{t("designer.archived")}</Alert>
      ) : null}
      {repaired.length > 0 ? (
        <Alert variant="warning">
          {t("designer.repaired", {
            parts: repaired.map((part) => t(`sections.${part}`)).join(", "),
          })}
        </Alert>
      ) : null}
      <TemplateDesigner
        templateId={template.id}
        version={template.version}
        initial={draft}
        savedDefault={template.isDefault}
        locale={locale as Locale}
        departments={options.departments}
        locations={options.locations}
      />
    </div>
  );
}
