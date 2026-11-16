import { describe, expect, it } from "vitest";
import {
  type ChartDepartment,
  type ChartPerson,
  buildCompanyChart,
  createsCycle,
  flattenUnits,
} from "./organogram";

function dept(
  id: string,
  parentId: string | null,
  options: Partial<ChartDepartment> = {},
): ChartDepartment {
  return {
    id,
    slug: id,
    name: id.toUpperCase(),
    parentId,
    kind: "UNIT",
    isStaff: false,
    reportsTo: null,
    memberCount: 0,
    head: null,
    ...options,
  };
}

const JAN: ChartPerson = { userId: "u1", name: "Jan", photoUrl: "/api/photos/u1?v=1" };
const NO_HOLDERS = { MANAGING_DIRECTOR: null, DEPUTY_DIRECTOR: null };

const COMPANY = [
  dept("juridico", null, { reportsTo: "DEPUTY_DIRECTOR", isStaff: true }),
  dept("financas", null, { reportsTo: "DEPUTY_DIRECTOR", kind: "DIRECTION" }),
  dept("contabilidade", "financas"),
  dept("operacoes", null, { reportsTo: "DEPUTY_DIRECTOR", kind: "DIRECTION" }),
  dept("manutencao", "operacoes"),
  dept("manutencao-civil", "manutencao"),
  dept("procurement", null, { reportsTo: "MANAGING_DIRECTOR" }),
];

describe("buildCompanyChart", () => {
  it("puts the position holders at the top", () => {
    const chart = buildCompanyChart(COMPANY, { ...NO_HOLDERS, MANAGING_DIRECTOR: JAN });
    expect(chart.managingDirector).toEqual(JAN);
    expect(chart.deputyDirector).toBeNull();
  });

  it("splits top-level departments by the position they report to", () => {
    const chart = buildCompanyChart(COMPANY, NO_HOLDERS);
    expect(chart.deputyStaff.map((node) => node.id)).toEqual(["juridico"]);
    expect(chart.directions.map((node) => node.id)).toEqual(["financas", "operacoes"]);
    expect(chart.directReports.map((node) => node.id)).toEqual(["procurement"]);
  });

  it("treats a top-level department without a position as a direct report", () => {
    const chart = buildCompanyChart([dept("nova", null)], NO_HOLDERS);
    expect(chart.directReports.map((node) => node.id)).toEqual(["nova"]);
  });

  it("treats a department whose parent is missing as top level", () => {
    const chart = buildCompanyChart(
      [dept("orfa", "gone", { reportsTo: "DEPUTY_DIRECTOR", kind: "DIRECTION" })],
      NO_HOLDERS,
    );
    expect(chart.directions.map((node) => node.id)).toEqual(["orfa"]);
  });

  it("places a new direction at the end of the columns", () => {
    const chart = buildCompanyChart(
      [
        ...COMPANY,
        dept("nova", null, { reportsTo: "DEPUTY_DIRECTOR", kind: "DIRECTION" }),
      ],
      NO_HOLDERS,
    );
    expect(chart.directions.map((node) => node.id)).toEqual([
      "financas",
      "operacoes",
      "nova",
    ]);
  });

  it("shows the same person as head of several areas", () => {
    const chief = { userId: "u9", name: "Chefe", photoUrl: null };
    const chart = buildCompanyChart(
      [
        dept("financas", null, {
          reportsTo: "DEPUTY_DIRECTOR",
          kind: "DIRECTION",
          head: chief,
        }),
        dept("procurement", null, { reportsTo: "MANAGING_DIRECTOR", head: chief }),
      ],
      NO_HOLDERS,
    );
    expect(chart.directions[0]?.head).toEqual(chief);
    expect(chart.directReports[0]?.head).toEqual(chief);
  });

  it("cuts cycles instead of looping", () => {
    const looped = [dept("a", null), dept("b", "a"), { ...dept("c", "b"), id: "a" }];
    expect(() => buildCompanyChart(looped, NO_HOLDERS)).not.toThrow();
  });
});

describe("flattenUnits", () => {
  it("lists nested units with their depth", () => {
    const operacoes = buildCompanyChart(COMPANY, NO_HOLDERS).directions[1]!;
    expect(flattenUnits(operacoes.children).map((u) => [u.node.id, u.depth])).toEqual([
      ["manutencao", 0],
      ["manutencao-civil", 1],
    ]);
  });

  it("names the unit a nested unit sits under", () => {
    const operacoes = buildCompanyChart(COMPANY, NO_HOLDERS).directions[1]!;
    expect(flattenUnits(operacoes.children).map((u) => u.parent?.name ?? null)).toEqual([
      null,
      "MANUTENCAO",
    ]);
  });
});

describe("createsCycle", () => {
  const parents = new Map<string, string | null>([
    ["operacoes", null],
    ["manutencao", "operacoes"],
    ["manutencao-civil", "manutencao"],
  ]);

  it("rejects a parent that sits below the department", () => {
    expect(createsCycle("operacoes", "manutencao-civil", parents)).toBe(true);
  });

  it("accepts a parent elsewhere in the tree", () => {
    expect(createsCycle("manutencao-civil", "operacoes", parents)).toBe(false);
  });
});
