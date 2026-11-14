import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { listManagerOptions, listRoleOptions } from "@/modules/admin/users/queries";
import { can } from "@/modules/authorization/policy";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import { UserForm } from "../user-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("new") };
}

export default async function NewUserPage() {
  const admin = await requirePermission("employees:manage");
  const [t, departments, locations, managers, roles] = await Promise.all([
    getTranslations("admin.users"),
    listDepartmentOptions(),
    listLocationOptions(),
    listManagerOptions(),
    listRoleOptions(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("new")} description={t("newDescription")} />
      <UserForm
        values={{
          email: "",
          firstName: "",
          lastName: "",
          jobTitle: "",
          employeeNo: "",
          departmentId: "",
          locationId: "",
          managerId: "",
          phoneExt: "",
          birthDate: "",
          hireDate: "",
          status: "ACTIVE",
          roles: ["employee"],
          managedDepartmentId: "",
        }}
        departments={departments}
        locations={locations}
        managers={managers.map((m) => ({ id: m.userId, name: m.displayName }))}
        roles={roles}
        canAssignRoles={can(admin.principal, "admin:roles")}
      />
    </div>
  );
}
