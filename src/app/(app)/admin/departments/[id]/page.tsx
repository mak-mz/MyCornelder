import { TranslationPanel } from "@/components/translations/translation-panel";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { listManagerOptions } from "@/modules/admin/users/queries";
import { firstParam } from "@/lib/search-params";
import {
  DEPARTMENT_KINDS,
  type DepartmentKind,
  ORG_POSITIONS,
  type OrgPosition,
} from "@/modules/departments/organogram";
import { DeleteDepartmentButton } from "../delete-department-button";
import { DepartmentAdminForm } from "../department-admin-form";

interface DepartmentAdminPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function isKind(value: string | undefined): value is DepartmentKind {
  return DEPARTMENT_KINDS.some((kind) => kind === value);
}

function isPosition(value: string | undefined): value is OrgPosition {
  return ORG_POSITIONS.some((position) => position === value);
}

/**
 * Saving here updates the wallet passes of every card it reaches, after the
 * response: room for a large batch.
 */
export const maxDuration = 60;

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
export default async function DepartmentAdminPage({
  params,
  searchParams,
}: DepartmentAdminPageProps) {
  const { id } = await params;
  // "Add here" links in the org chart open the form already placed.
  const query = await searchParams;
  const placedKind = firstParam(query.kind);
  const placedReportsTo = firstParam(query.reportsTo);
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
  // A department added from the org chart goes to the end of its group.
  const placedParentId = isNew ? (firstParam(query.parentId) ?? null) : null;
  const lastSibling = placedParentId
    ? await db.department.aggregate({
        where: { parentId: placedParentId },
        _max: { sortOrder: true },
      })
    : null;
  const memberCount = department
    ? await db.employeeProfile.count({ where: { departmentId: department.id } })
    : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={isNew ? t("new") : (department?.name ?? "")} />
      <DepartmentAdminForm
        values={{
          id: department?.id,
          name: department?.name ?? "",
          description: department?.description ?? "",
          parentId: department
            ? (department.parentId ?? "")
            : (firstParam(query.parentId) ?? ""),
          headId: department?.headId ?? "",
          email: department?.email ?? "",
          phoneExt: department?.phoneExt ?? "",
          sortOrder: department?.sortOrder ?? (lastSibling?._max.sortOrder ?? -1) + 1,
          isActive: department?.isActive ?? true,
          kind: department?.kind ?? (isKind(placedKind) ? placedKind : "UNIT"),
          isStaff: department?.isStaff ?? firstParam(query.staff) === "1",
          reportsTo: department
            ? (department.reportsTo ?? "")
            : isPosition(placedReportsTo)
              ? placedReportsTo
              : "",
        }}
        departments={departments}
        people={people.map((person) => ({ id: person.userId, name: person.displayName }))}
      />
      {department ? (
        <section className="border-danger/30 bg-surface space-y-3 rounded-lg border p-5">
          <h2 className="text-danger text-base font-semibold">{t("delete.title")}</h2>
          <DeleteDepartmentButton
            departmentId={department.id}
            name={department.name}
            memberCount={memberCount}
          />
        </section>
      ) : null}
      {department ? <TranslationPanel type="department" id={department.id} /> : null}
    </div>
  );
}
