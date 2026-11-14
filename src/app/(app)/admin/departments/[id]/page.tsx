import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { listManagerOptions } from "@/modules/admin/users/queries";
import { DepartmentAdminForm } from "../department-admin-form";

interface DepartmentAdminPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: DepartmentAdminPageProps): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations("admin.departments");
  if (id === "new") return { title: t("new") };
  const department = await db.department.findUnique({
    where: { id },
    select: { name: true },
  });
  return { title: department?.name ?? "" };
}

/** Handles both /admin/departments/new and /admin/departments/:id. */
export default async function DepartmentAdminPage({ params }: DepartmentAdminPageProps) {
  const { id } = await params;
  await requirePermission("departments:manage");
  const isNew = id === "new";
  const [t, department, departments, people] = await Promise.all([
    getTranslations("admin.departments"),
    isNew ? Promise.resolve(null) : db.department.findUnique({ where: { id } }),
    db.department.findMany({
      select: { id: true, name: true },
      orderBy: { sortOrder: "asc" },
    }),
    listManagerOptions(),
  ]);
  if (!isNew && !department) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={isNew ? t("new") : (department?.name ?? "")} />
      <DepartmentAdminForm
        values={{
          id: department?.id,
          name: department?.name ?? "",
          description: department?.description ?? "",
          parentId: department?.parentId ?? "",
          headId: department?.headId ?? "",
          email: department?.email ?? "",
          phoneExt: department?.phoneExt ?? "",
          sortOrder: department?.sortOrder ?? 0,
          isActive: department?.isActive ?? true,
        }}
        departments={departments}
        people={people.map((person) => ({ id: person.userId, name: person.displayName }))}
      />
    </div>
  );
}
