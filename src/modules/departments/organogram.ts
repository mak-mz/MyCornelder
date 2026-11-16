/**
 * The company org chart, built from the `Department` table: each department's
 * parent, kind and `isStaff` flag decide where its box goes, so a new
 * department appears in the right place as soon as it is saved.
 *
 * Layout, top to bottom (see `CompanyOrgChart`):
 *   BOARD      the managing director's office, the top box
 *   EXECUTIVE  the deputy executive director, below the top box
 *   DIRECTION  columns below the executive, each opening to list its units
 *   UNIT       sections inside a direction; directly under the top box they
 *              form the "report directly to the managing director" group
 * `isStaff` units sit beside their parent instead of below it.
 */

export const DEPARTMENT_KINDS = ["BOARD", "EXECUTIVE", "DIRECTION", "UNIT"] as const;
export type DepartmentKind = (typeof DEPARTMENT_KINDS)[number];

/** Source of the published chart, shown under it. */
export const ORGANOGRAM_SOURCE = {
  basis: "Ordem de Serviço n.º 19/2021",
  updatedOn: "2026-11-04",
} as const;

export interface ChartDepartment {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  kind: DepartmentKind;
  isStaff: boolean;
  memberCount: number;
  head: ChartHead | null;
}

/** The person responsible for a box. */
export interface ChartHead {
  userId: string;
  name: string;
  photoUrl: string | null;
}

export interface ChartNode {
  id: string;
  slug: string;
  name: string;
  kind: DepartmentKind;
  memberCount: number;
  head: ChartHead | null;
  /** Support units shown beside this box. */
  staff: ChartNode[];
  /** Units shown below this box, in order. */
  children: ChartNode[];
}

/**
 * Turns the (already ordered) departments into the chart's tree. The top is
 * the first BOARD department without a parent; null when there is none.
 * Departments outside that tree are left out; cycles are cut.
 */
export function buildCompanyChart(
  departments: readonly ChartDepartment[],
): ChartNode | null {
  const root = departments.find((d) => d.kind === "BOARD" && d.parentId === null);
  if (!root) return null;

  const build = (department: ChartDepartment, path: ReadonlySet<string>): ChartNode => {
    const inner = new Set([...path, department.id]);
    const below = departments
      .filter((d) => d.parentId === department.id && !inner.has(d.id))
      .map((d) => ({ department: d, node: build(d, inner) }));
    return {
      id: department.id,
      slug: department.slug,
      name: department.name,
      kind: department.kind,
      memberCount: department.memberCount,
      head: department.head,
      staff: below.filter((b) => b.department.isStaff).map((b) => b.node),
      children: below.filter((b) => !b.department.isStaff).map((b) => b.node),
    };
  };
  return build(root, new Set());
}

/** How the top box's children split into the chart's three areas. */
export interface ChartAreas {
  executives: ChartNode[];
  /** Directions hanging straight from the top box (no executive between). */
  directions: ChartNode[];
  directReports: ChartNode[];
}

export function chartAreas(root: ChartNode): ChartAreas {
  return {
    executives: root.children.filter((node) => node.kind === "EXECUTIVE"),
    directions: root.children.filter((node) => node.kind === "DIRECTION"),
    directReports: root.children.filter(
      (node) => node.kind === "UNIT" || node.kind === "BOARD",
    ),
  };
}

/** A unit and everything below it, flattened with its depth for indenting. */
export function flattenUnits(
  nodes: readonly ChartNode[],
  depth = 0,
): { node: ChartNode; depth: number }[] {
  return nodes.flatMap((node) => [
    { node, depth },
    ...flattenUnits([...node.staff, ...node.children], depth + 1),
  ]);
}

/** True when making `parentId` the parent of `departmentId` creates a loop. */
export function createsCycle(
  departmentId: string,
  parentId: string,
  parents: ReadonlyMap<string, string | null>,
): boolean {
  const seen = new Set<string>();
  let current: string | null | undefined = parentId;
  while (current && !seen.has(current)) {
    if (current === departmentId) return true;
    seen.add(current);
    current = parents.get(current);
  }
  return false;
}
