import { describe, expect, it } from "vitest";
import {
  type ChartDepartment,
  buildCompanyChart,
  chartAreas,
  createsCycle,
  flattenUnits,
} from "./organogram";

function dept(
  id: string,
  parentId: string | null,
  kind: ChartDepartment["kind"] = "UNIT",
  isStaff = false,
): ChartDepartment {
  return {
    id,
    slug: id,
    name: id.toUpperCase(),
    parentId,
    kind,
    isStaff,
    memberCount: 0,
    head: null,
  };
}

const COMPANY = [
  dept("ad", null, "BOARD"),
  dept("dea", "ad", "EXECUTIVE"),
  dept("juridico", "dea", "UNIT", true),
  dept("financas", "dea", "DIRECTION"),
  dept("contabilidade", "financas"),
  dept("operacoes", "dea", "DIRECTION"),
  dept("manutencao", "operacoes"),
  dept("manutencao-civil", "manutencao"),
  dept("procurement", "ad"),
];

describe("buildCompanyChart", () => {
  it("starts at the board department with no parent", () => {
    expect(buildCompanyChart(COMPANY)?.id).toBe("ad");
  });

  it("returns null when there is no board department", () => {
    expect(buildCompanyChart([dept("x", null)])).toBeNull();
  });

  it("puts staff units beside their parent and the rest below", () => {
    const dea = buildCompanyChart(COMPANY)?.children.find((node) => node.id === "dea");
    expect(dea?.staff.map((node) => node.id)).toEqual(["juridico"]);
    expect(dea?.children.map((node) => node.id)).toEqual(["financas", "operacoes"]);
  });

  it("places a new direction under the executive in the given order", () => {
    const withNew = [
      ...COMPANY.slice(0, 6),
      dept("nova", "dea", "DIRECTION"),
      ...COMPANY.slice(6),
    ];
    const dea = buildCompanyChart(withNew)?.children[0];
    expect(dea?.children.map((node) => node.id)).toEqual([
      "financas",
      "operacoes",
      "nova",
    ]);
  });

  it("cuts cycles instead of looping", () => {
    const looped = [
      dept("ad", null, "BOARD"),
      dept("a", "ad"),
      dept("b", "a"),
      { ...dept("a2", "b"), id: "a" },
    ];
    expect(() => buildCompanyChart(looped)).not.toThrow();
  });
});

describe("chartAreas", () => {
  it("splits the top box's children into executives, directions and direct reports", () => {
    const root = buildCompanyChart([...COMPANY, dept("direct-dir", "ad", "DIRECTION")]);
    const areas = chartAreas(root!);
    expect(areas.executives.map((node) => node.id)).toEqual(["dea"]);
    expect(areas.directions.map((node) => node.id)).toEqual(["direct-dir"]);
    expect(areas.directReports.map((node) => node.id)).toEqual(["procurement"]);
  });
});

describe("flattenUnits", () => {
  it("lists nested units with their depth", () => {
    const operacoes = buildCompanyChart(COMPANY)!.children[0]!.children[1]!;
    expect(flattenUnits(operacoes.children).map((u) => [u.node.id, u.depth])).toEqual([
      ["manutencao", 0],
      ["manutencao-civil", 1],
    ]);
  });
});

describe("createsCycle", () => {
  const parents = new Map<string, string | null>([
    ["ad", null],
    ["dea", "ad"],
    ["financas", "dea"],
  ]);

  it("rejects a parent that sits below the department", () => {
    expect(createsCycle("dea", "financas", parents)).toBe(true);
  });

  it("accepts a parent elsewhere in the tree", () => {
    expect(createsCycle("financas", "ad", parents)).toBe(false);
  });
});
