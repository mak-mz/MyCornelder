/**
 * The company org chart, built from the `Department` table plus the two
 * positions at the top, which are people rather than departments:
 *
 *   MANAGING_DIRECTOR  the top box (Administrador Delegado)
 *   DEPUTY_DIRECTOR    below it (Director Executivo Adjunto)
 *
 * A top-level department (no parent) says which position it reports to:
 * under the deputy it is a column (a direction) or, with `isStaff`, a support
 * unit beside the deputy; under the managing director it joins the "report
 * directly" group. Departments with a parent sit inside that parent's box.
 */

export const DEPARTMENT_KINDS = ["DIRECTION", "UNIT"] as const;
export type DepartmentKind = (typeof DEPARTMENT_KINDS)[number];

export const ORG_POSITIONS = ["MANAGING_DIRECTOR", "DEPUTY_DIRECTOR"] as const;
export type OrgPosition = (typeof ORG_POSITIONS)[number];

/** Source of the published chart, used in the default note under it. */
export const ORGANOGRAM_SOURCE = {
  basis: "Ordem de Serviço n.º 19/2021",
  updatedOn: "2026-11-04",
} as const;

/** A person shown in a box: the holder of a position or a department's head. */
export interface ChartPerson {
  userId: string;
  name: string;
  photoUrl: string | null;
  /** Shown in the card that opens over the photo. */
  jobTitle?: string | null;
  phoneExt?: string | null;
  email?: string | null;
}

export interface ChartDepartment {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  kind: DepartmentKind;
  isStaff: boolean;
  reportsTo: OrgPosition | null;
  memberCount: number;
  head: ChartPerson | null;
}

export interface ChartNode {
  id: string;
  slug: string;
  name: string;
  kind: DepartmentKind;
  memberCount: number;
  head: ChartPerson | null;
  /** Support units shown beside this box. */
  staff: ChartNode[];
  /** Units shown below this box, in order. */
  children: ChartNode[];
}

export interface CompanyChart {
  managingDirector: ChartPerson | null;
  deputyDirector: ChartPerson | null;
  /** Support units beside the deputy executive director. */
  deputyStaff: ChartNode[];
  /** Columns below the deputy executive director. */
  directions: ChartNode[];
  /** Units that report directly to the managing director. */
  directReports: ChartNode[];
}

/**
 * Turns the (already ordered) departments and the position holders into the
 * chart. A department whose parent is not in the list counts as top level;
 * one without `reportsTo` reports to the managing director. Cycles are cut.
 */
export function buildCompanyChart(
  departments: readonly ChartDepartment[],
  holders: Readonly<Record<OrgPosition, ChartPerson | null>>,
): CompanyChart {
  const ids = new Set(departments.map((department) => department.id));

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

  const top = departments.filter((d) => !d.parentId || !ids.has(d.parentId));
  const underDeputy = top.filter((d) => d.reportsTo === "DEPUTY_DIRECTOR");
  return {
    managingDirector: holders.MANAGING_DIRECTOR,
    deputyDirector: holders.DEPUTY_DIRECTOR,
    deputyStaff: underDeputy.filter((d) => d.isStaff).map((d) => build(d, new Set())),
    directions: underDeputy.filter((d) => !d.isStaff).map((d) => build(d, new Set())),
    directReports: top
      .filter((d) => d.reportsTo !== "DEPUTY_DIRECTOR")
      .map((d) => build(d, new Set())),
  };
}

/** A unit in a flattened list, with the unit it sits under (if nested). */
export interface FlatUnit {
  node: ChartNode;
  depth: number;
  parent: ChartNode | null;
}

/** A unit and everything below it, flattened in order. */
export function flattenUnits(
  nodes: readonly ChartNode[],
  depth = 0,
  parent: ChartNode | null = null,
): FlatUnit[] {
  return nodes.flatMap((node) => [
    { node, depth, parent },
    ...flattenUnits([...node.staff, ...node.children], depth + 1, node),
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
