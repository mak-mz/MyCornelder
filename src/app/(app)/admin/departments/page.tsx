import { Alert } from "@/components/ui/alert";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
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
import { db } from "@/lib/db";
import { listManagerOptions } from "@/modules/admin/users/queries";
import { formatDate } from "@/lib/format";
import { ORGANOGRAM_SOURCE } from "@/modules/departments/organogram";
import { getChartNote, getPositionHolderIds } from "@/modules/departments/positions";
import { ChartNoteForm, PositionsForm } from "./positions-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.departments");
  return { title: t("title") };
}

export default async function AdminDepartmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  await requirePermission("departments:manage");
  const { deleted } = await searchParams;
  const [t, tChart, locale, note, departments, holders, people] = await Promise.all([
    getTranslations("admin.departments"),
    getTranslations("departments.organogram"),
    getLocale(),
    getChartNote(),
    db.department.findMany({
      select: {
        id: true,
        name: true,
        isActive: true,
        sortOrder: true,
        parent: { select: { name: true } },
        head: { select: { profile: { select: { displayName: true } } } },
        _count: { select: { members: true } },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    getPositionHolderIds(),
    listManagerOptions(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Link href="/admin/departments/new" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            {t("new")}
          </Link>
        }
      />
      {deleted ? <Alert variant="success">{t("delete.done")}</Alert> : null}
      <PositionsForm
        holders={holders}
        people={people.map((person) => ({ id: person.userId, name: person.displayName }))}
      />
      <ChartNoteForm
        note={
          note ??
          tChart("basis", {
            basis: ORGANOGRAM_SOURCE.basis,
            date: formatDate(ORGANOGRAM_SOURCE.updatedOn, locale),
          })
        }
      />
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>{t("fields.name")}</TableHeaderCell>
            <TableHeaderCell>{t("fields.parent")}</TableHeaderCell>
            <TableHeaderCell>{t("fields.head")}</TableHeaderCell>
            <TableHeaderCell>{t("members")}</TableHeaderCell>
            <TableHeaderCell>{t("fields.isActive")}</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {departments.map((department) => (
            <TableRow key={department.id}>
              <TableCell>
                <Link
                  href={`/admin/departments/${department.id}`}
                  className="font-medium hover:underline"
                >
                  {department.name}
                </Link>
              </TableCell>
              <TableCell>{department.parent?.name ?? "—"}</TableCell>
              <TableCell>{department.head?.profile?.displayName ?? "—"}</TableCell>
              <TableCell>{department._count.members}</TableCell>
              <TableCell>
                <Badge variant={department.isActive ? "success" : "neutral"}>
                  {department.isActive ? t("active") : t("inactive")}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
