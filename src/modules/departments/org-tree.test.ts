import { describe, expect, it } from "vitest";
import { type OrgSource, buildOrgTree } from "./org-tree";

function person(
  userId: string,
  departmentId: string | null,
  brigadeId: string | null = null,
) {
  return {
    userId,
    displayName: userId,
    jobTitle: null,
    photoUrl: null,
    departmentId,
    brigadeId,
  };
}

/** Operations with two terminals; the container terminal has two brigades. */
const source: OrgSource = {
  departments: [
    {
      id: "ops",
      slug: "operacoes",
      name: "Operações",
      parentId: "dir",
      headId: "ana",
      sortOrder: 0,
    },
    {
      id: "tc",
      slug: "tc",
      name: "Terminal de Contentores",
      parentId: "ops",
      headId: "rui",
      sortOrder: 1,
    },
    {
      id: "tcg",
      slug: "tcg",
      name: "Terminal de Carga Geral",
      parentId: "ops",
      headId: null,
      sortOrder: 0,
    },
    {
      id: "dir",
      slug: "direccao",
      name: "Direcção",
      parentId: null,
      headId: null,
      sortOrder: 0,
    },
  ],
  brigades: [
    { id: "b-b", departmentId: "tc", name: "Brigada B", leaderId: "eva", sortOrder: 1 },
    { id: "b-a", departmentId: "tc", name: "Brigada A", leaderId: "joao", sortOrder: 0 },
  ],
  people: [
    person("ana", "ops"),
    person("zeca", "ops"),
    person("rui", "tc"),
    person("joao", "tc", "b-a"),
    person("maria", "tc", "b-a"),
    person("eva", "tc", "b-b"),
    person("luis", "tc", "b-b"),
    person("paula", "tcg"),
    person("outro", "dir"),
  ],
};

describe("buildOrgTree", () => {
  it("nests sub-units under the unit, in their sort order", () => {
    const tree = buildOrgTree("ops", source);

    expect(tree?.name).toBe("Operações");
    expect(tree?.children.map((child) => child.name)).toEqual([
      "Terminal de Carga Geral",
      "Terminal de Contentores",
    ]);
  });

  it("shows the head apart from the unit's other people", () => {
    const tree = buildOrgTree("ops", source);

    expect(tree?.head?.userId).toBe("ana");
    expect(tree?.people.map((p) => p.userId)).toEqual(["zeca"]);
  });

  it("puts brigade members under their brigade, led by its chief", () => {
    const terminal = buildOrgTree("ops", source)?.children[1];

    expect(terminal?.people).toEqual([]);
    expect(
      terminal?.brigades.map((b) => [
        b.name,
        b.leader?.userId,
        b.members.map((m) => m.userId),
      ]),
    ).toEqual([
      ["Brigada A", "joao", ["maria"]],
      ["Brigada B", "eva", ["luis"]],
    ]);
  });

  it("counts everyone in the unit and below once", () => {
    const tree = buildOrgTree("ops", source);

    expect(tree?.total).toBe(8);
    expect(tree?.children[1]?.total).toBe(5);
  });

  it("returns null for an unknown unit and survives a loop in the parents", () => {
    expect(buildOrgTree("nope", source)).toBeNull();
    const looped: OrgSource = {
      ...source,
      departments: [
        { id: "a", slug: "a", name: "A", parentId: "b", headId: null, sortOrder: 0 },
        { id: "b", slug: "b", name: "B", parentId: "a", headId: null, sortOrder: 0 },
      ],
    };
    expect(buildOrgTree("a", looped)?.children[0]?.children).toEqual([]);
  });
});
