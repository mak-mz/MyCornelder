import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { PERMISSIONS } from "@/modules/authorization/permissions";
import { RolePermissionsForm } from "./role-permissions-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.roles");
  return { title: t("title") };
}

function groupPermissions() {
  const groups = new Map<string, { key: string; description: string }[]>();
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    const resource = key.split(":")[0];
    groups.set(resource, [...(groups.get(resource) ?? []), { key, description }]);
  }
  return [...groups.entries()].map(([resource, permissions]) => ({
    resource,
    permissions,
  }));
}

export default async function AdminRolesPage() {
  await requirePermission("admin:roles");
  const [t, tRoles, roles] = await Promise.all([
    getTranslations("admin.roles"),
    getTranslations("roles"),
    db.role.findMany({
      select: {
        key: true,
        name: true,
        description: true,
        permissions: { select: { permission: { select: { key: true } } } },
        _count: { select: { users: true } },
      },
      orderBy: { name: "asc" },
    }),
  ]);
  const groups = groupPermissions();

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {roles.map((role) => (
        <Card key={role.key}>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>{tRoles(`${role.key}.name`)}</CardTitle>
              <p className="text-muted-foreground text-sm">
                {tRoles(`${role.key}.description`)}
              </p>
            </div>
            <Badge>{t("userCount", { count: role._count.users })}</Badge>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="text-primary cursor-pointer text-sm font-medium">
                {t("editPermissions", { count: role.permissions.length })}
              </summary>
              <div className="pt-4">
                <RolePermissionsForm
                  roleKey={role.key}
                  locked={role.key === "system_admin"}
                  granted={role.permissions.map((p) => p.permission.key)}
                  groups={groups}
                />
              </div>
            </details>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
