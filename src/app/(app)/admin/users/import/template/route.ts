import { getCurrentUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { buildImportTemplate, exampleRows } from "@/modules/admin/import/workbook";
import { can } from "@/modules/authorization/policy";

/**
 * Downloads the employee import template, with current lists of valid values.
 * `?example=1` adds fictional rows showing how each column is filled.
 */
export async function GET(request: Request): Promise<Response> {
  const withExample = new URL(request.url).searchParams.has("example");
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  if (!can(user.principal, "employees:manage"))
    return new Response(null, { status: 403 });

  const [departments, locations, roles] = await Promise.all([
    db.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.location.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.role.findMany({ orderBy: { name: "asc" } }),
  ]);
  const lists = {
    departments: departments.map((department) => department.name),
    locations: locations.map((location) => location.name),
    roles: roles.map((role) => role.name),
  };
  const workbook = await buildImportTemplate(
    lists,
    withExample ? exampleRows(lists.departments, lists.locations) : [],
  );
  const fileName = withExample
    ? "exemplo-colaboradores.xlsx"
    : "modelo-colaboradores.xlsx";

  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
