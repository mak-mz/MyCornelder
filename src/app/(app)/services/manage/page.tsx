import { Briefcase, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ServiceIcon } from "@/components/services/service-icon";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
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
import { listAllServices } from "@/modules/services/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("services");
  return { title: t("manage") };
}

export default async function ManageServicesPage() {
  await requirePermission("services:manage");
  const [links, t] = await Promise.all([listAllServices(), getTranslations("services")]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("manageTitle")}
        description={t("manageDescription")}
        actions={
          <Link href="/services/manage/new" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            {t("newService")}
          </Link>
        }
      />
      {links.length === 0 ? (
        <EmptyState icon={Briefcase} title={t("empty")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.service")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.category")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.url")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.order")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {links.map((link) => (
              <TableRow key={link.id}>
                <TableCell>
                  <Link
                    href={`/services/manage/${link.id}`}
                    className="flex items-center gap-2 font-medium hover:underline"
                  >
                    <ServiceIcon name={link.icon} className="text-primary size-4" />
                    {link.title}
                  </Link>
                </TableCell>
                <TableCell>{link.category?.name ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground max-w-xs truncate text-xs">
                  {link.url}
                </TableCell>
                <TableCell>{link.sortOrder}</TableCell>
                <TableCell>
                  <Badge variant={link.isActive ? "success" : "neutral"}>
                    {link.isActive ? t("active") : t("inactive")}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
