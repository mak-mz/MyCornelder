import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { canManageDepartment } from "@/modules/departments/actions";
import { getDepartmentBySlug } from "@/modules/departments/queries";
import { DepartmentForm } from "./department-form";

interface EditDepartmentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: EditDepartmentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [department, t] = await Promise.all([
    getDepartmentBySlug(slug),
    getTranslations("departments"),
  ]);
  return { title: department ? `${t("edit")} · ${department.name}` : t("edit") };
}

export default async function EditDepartmentPage({ params }: EditDepartmentPageProps) {
  const { slug } = await params;
  await requirePermission("departments:view");
  const department = await getDepartmentBySlug(slug);
  if (!department) notFound();
  if (!(await canManageDepartment(department.id))) forbidden();

  const t = await getTranslations("departments");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={department.name} description={t("editDescription")} />
      <DepartmentForm
        department={{
          id: department.id,
          slug: department.slug,
          description: department.description,
          email: department.email,
          phoneExt: department.phoneExt,
        }}
      />
    </div>
  );
}
