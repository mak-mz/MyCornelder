import { getCurrentUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { buildImportTemplate } from "@/modules/admin/import/workbook";
import { can } from "@/modules/authorization/policy";

/** Downloads the employee import template, with current lists of valid values. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!can(user.principal, "employees:manage"))
    return new Response(null, { status: 403 });

  const [departments, locations, roles] = await Promise.all([
    db.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.location.findMany({ orderBy: { name: "asc" } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
  ]);
  const workbook = await buildImportTemplate({
    departments: departments.map((department) => department.name),
    locations: locations.map((location) => location.name),
    roles: roles.map((role) => role.name),
  });

  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="modelo-colaboradores.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
