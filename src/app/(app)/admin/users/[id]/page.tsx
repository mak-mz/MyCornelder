import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PhotoUploader } from "@/components/directory/photo-uploader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { profilePhotoUrl } from "@/lib/photos";
import {
  getUserForEdit,
  listManagerOptions,
  listRoleOptions,
} from "@/modules/admin/users/queries";
import { can } from "@/modules/authorization/policy";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import { DeleteUserButton, SetPasswordForm } from "../account-controls";
import { ResetPasswordButton } from "../reset-password-button";
import { UserForm } from "../user-form";

interface EditUserPageProps {
  params: Promise<{ id: string }>;
}

function toDateInput(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export async function generateMetadata({ params }: EditUserPageProps): Promise<Metadata> {
  const { id } = await params;
  const user = await getUserForEdit(id);
  return {
    title: user?.profile ? `${user.profile.firstName} ${user.profile.lastName}` : "",
  };
}

export default async function EditUserPage({ params }: EditUserPageProps) {
  const { id } = await params;
  const admin = await requirePermission("employees:manage");
  const user = await getUserForEdit(id);
  if (!user) notFound();

  const [t, tPhoto, locale, departments, locations, managers, roles] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations("photo"),
    getLocale(),
    listDepartmentOptions(),
    listLocationOptions(),
    listManagerOptions(),
    listRoleOptions(),
  ]);
  const profile = user.profile;
  const managed = user.roles.find(({ role }) => role.key === "department_manager");
  const status = user.status === "INVITED" ? "ACTIVE" : user.status;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href="/admin/users"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToList")}
      </Link>
      <PageHeader
        title={profile ? `${profile.firstName} ${profile.lastName}` : user.email}
        description={user.email}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <UserForm
          values={{
            id: user.id,
            email: user.email,
            firstName: profile?.firstName ?? "",
            lastName: profile?.lastName ?? "",
            jobTitle: profile?.jobTitle ?? "",
            employeeNo: profile?.employeeNo ?? "",
            departmentId: profile?.departmentId ?? "",
            locationId: profile?.locationId ?? "",
            managerId: profile?.managerId ?? "",
            phoneExt: profile?.phoneExt ?? "",
            birthDate: toDateInput(profile?.birthDate),
            hireDate: toDateInput(profile?.hireDate),
            status,
            roles: user.roles.map(({ role }) => role.key),
            managedDepartmentId: managed?.departmentId ?? "",
          }}
          departments={departments}
          locations={locations}
          managers={managers.map((m) => ({ id: m.userId, name: m.displayName }))}
          roles={roles}
          canAssignRoles={can(admin.principal, "admin:roles")}
        />
        <aside className="space-y-6">
          {profile ? (
            <Card>
              <CardHeader>
                <CardTitle>{tPhoto("title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <PhotoUploader
                  userId={user.id}
                  displayName={profile.displayName}
                  photoUrl={profilePhotoUrl(user.id, profile.photoKey)}
                />
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>{t("account")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="text-muted-foreground space-y-1 text-xs">
                <div>
                  <dt className="inline">{t("columns.lastLogin")}: </dt>
                  <dd className="inline">
                    {user.lastLoginAt
                      ? formatDateTime(user.lastLoginAt, locale)
                      : t("never")}
                  </dd>
                </div>
                <div>
                  <dt className="inline">{t("failedLogins")}: </dt>
                  <dd className="inline">{user.failedLogins}</dd>
                </div>
                <div>
                  <dt className="inline">{t("createdAt")}: </dt>
                  <dd className="inline">{formatDateTime(user.createdAt, locale)}</dd>
                </div>
              </dl>
              <ResetPasswordButton userId={user.id} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("setPassword.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <SetPasswordForm userId={user.id} />
            </CardContent>
          </Card>
          {user.id !== admin.id ? (
            <Card className="border-danger/30">
              <CardHeader>
                <CardTitle className="text-danger">{t("delete.title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <DeleteUserButton
                  userId={user.id}
                  name={profile?.displayName ?? user.email}
                />
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
