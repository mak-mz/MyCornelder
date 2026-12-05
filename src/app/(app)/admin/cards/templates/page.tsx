import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CreateTemplateForm } from "@/components/cards/templates/create-template-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/principal";
import { type TemplateListRow, listTemplates } from "@/modules/cards/template-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("adminCards.templates");
  return { title: t("title") };
}

export default async function CardTemplatesPage() {
  await requirePermission("cards:manage_templates");
  const [t, tCards, templates] = await Promise.all([
    getTranslations("adminCards.templates"),
    getTranslations("adminCards"),
    listTemplates(),
  ]);
  const assignment = (template: TemplateListRow): string => {
    const parts = [template.department?.name, template.location?.name].filter(Boolean);
    if (parts.length > 0) return parts.join(" · ");
    return template.isDefault ? t("list.everyone") : t("list.unassigned");
  };

  return (
    <div className="space-y-6">
      <Link
        href="/admin/cards"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tCards("title")}
      </Link>
      <PageHeader title={t("title")} description={t("description")} />

      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>{t("list.name")}</TableHeaderCell>
            <TableHeaderCell>{t("list.assignment")}</TableHeaderCell>
            <TableHeaderCell>{t("list.cards")}</TableHeaderCell>
            <TableHeaderCell>{t("list.status")}</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {templates.map((template) => (
            <TableRow key={template.id}>
              <TableCell>
                <Link
                  href={`/admin/cards/templates/${template.id}`}
                  className="font-medium hover:underline"
                >
                  {template.name}
                </Link>
              </TableCell>
              <TableCell>{assignment(template)}</TableCell>
              <TableCell className="tabular-nums">{template._count.cards}</TableCell>
              <TableCell>
                {template.archivedAt ? (
                  <Badge variant="neutral">{t("list.archived")}</Badge>
                ) : template.isDefault ? (
                  <Badge variant="info">{t("list.default")}</Badge>
                ) : (
                  <Badge variant="success">{t("list.live")}</Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Card>
        <CardContent className="space-y-3 pt-6">
          <h2 className="text-base font-semibold">{t("list.new")}</h2>
          <CreateTemplateForm
            templates={templates.map(({ id, name }) => ({ id, name }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
