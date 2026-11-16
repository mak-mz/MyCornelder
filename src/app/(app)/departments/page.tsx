import { Building2, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CompanyOrgChart } from "@/components/departments/company-org-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { can } from "@/modules/authorization/policy";
import { ORGANOGRAM_SOURCE, buildCompanyChart } from "@/modules/departments/organogram";
import { getChartNote, getPositionHolders } from "@/modules/departments/positions";
import { listDepartments } from "@/modules/departments/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("departments") };
}

export default async function DepartmentsPage() {
  const user = await requirePermission("departments:view");
  const [departments, holders, note, t, locale] = await Promise.all([
    listDepartments(),
    getPositionHolders(),
    getChartNote(),
    getTranslations("departments"),
    getLocale(),
  ]);
  const chart = buildCompanyChart(
    departments.map((department) => ({
      ...department,
      head: department.head
        ? {
            userId: department.head.userId,
            name: department.head.displayName,
            photoUrl: department.head.photoUrl,
            jobTitle: department.head.jobTitle,
            phoneExt: department.head.phoneExt,
            email: department.head.email,
          }
        : null,
    })),
    holders,
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <CompanyOrgChart
        chart={chart}
        note={
          note ??
          t("organogram.basis", {
            basis: ORGANOGRAM_SOURCE.basis,
            date: formatDate(ORGANOGRAM_SOURCE.updatedOn, locale),
          })
        }
        canManage={can(user.principal, "departments:manage")}
      />

      <h2 className="text-lg font-semibold">{t("organogram.allDepartments")}</h2>

      {departments.length === 0 ? (
        <EmptyState icon={Building2} title={t("empty")} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {departments.map((department) => (
            <li
              key={department.id}
              className="border-border bg-surface hover:border-accent/50 flex flex-col rounded-lg border p-5 shadow-xs transition-colors"
            >
              <Link
                href={`/departments/${department.slug}`}
                className="text-lg font-semibold hover:underline"
              >
                {department.name}
              </Link>
              {department.description ? (
                <p className="text-muted-foreground mt-1 line-clamp-3 text-sm">
                  {department.description}
                </p>
              ) : null}
              <dl className="text-muted-foreground mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                <div className="flex items-center gap-1.5">
                  <Users className="size-3.5" aria-hidden="true" />
                  <dd>{t("memberCount", { count: department.memberCount })}</dd>
                </div>
                {department.head ? (
                  <div>
                    <dt className="sr-only">{t("head")}</dt>
                    <dd>
                      {t("head")}:{" "}
                      <Link
                        href={`/directory/${department.head.userId}`}
                        className="text-foreground hover:underline"
                      >
                        {department.head.displayName}
                      </Link>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
