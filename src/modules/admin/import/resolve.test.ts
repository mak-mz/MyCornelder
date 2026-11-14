import { describe, expect, it } from "vitest";
import type { ImportRow } from "./parse";
import { type ImportLookups, resolveImport } from "./resolve";

const lookups: ImportLookups = {
  departments: [
    { id: "d-hr", name: "Recursos Humanos", slug: "recursos-humanos" },
    { id: "d-ops", name: "Operações Portuárias", slug: "operacoes-portuarias" },
  ],
  locations: [{ id: "l-beira", name: "Porto da Beira" }],
  roles: [
    { key: "employee", name: "Colaborador" },
    { key: "hr", name: "Recursos Humanos" },
  ],
  existingUsers: new Map([
    ["existing@cornelder.co.mz", { id: "u1", deleted: false }],
    ["gone@cornelder.co.mz", { id: "u2", deleted: true }],
  ]),
  canAssignRoles: false,
};

function importRow(overrides: Partial<ImportRow>): ImportRow {
  return {
    line: 2,
    email: "new@cornelder.co.mz",
    firstName: "Nova",
    lastName: "Pessoa",
    employeeNo: null,
    jobTitle: null,
    department: null,
    location: null,
    managerEmail: null,
    phoneExt: null,
    mobilePhone: null,
    birthDate: null,
    hireDate: null,
    roles: [],
    ...overrides,
  };
}

describe("resolveImport", () => {
  it("creates new people and updates existing ones, matching names loosely", () => {
    const [created, updated] = resolveImport(
      [
        importRow({ department: "operacoes portuarias", location: "PORTO DA BEIRA" }),
        importRow({
          line: 3,
          email: "existing@cornelder.co.mz",
          department: "recursos-humanos",
        }),
      ],
      lookups,
    );
    expect(created).toMatchObject({
      action: "create",
      departmentId: "d-ops",
      locationId: "l-beira",
      roleKeys: ["employee"],
      errors: [],
    });
    expect(updated).toMatchObject({
      action: "update",
      userId: "u1",
      departmentId: "d-hr",
    });
  });

  it("accepts a manager who is in the same file or already exists", () => {
    const plan = resolveImport(
      [
        importRow({ managerEmail: "boss@cornelder.co.mz" }),
        importRow({
          line: 3,
          email: "boss@cornelder.co.mz",
          managerEmail: "existing@cornelder.co.mz",
        }),
      ],
      lookups,
    );
    expect(plan.map((row) => row.action)).toEqual(["create", "create"]);
  });

  it("reports unknown references and a deleted account", () => {
    const [row, deleted] = resolveImport(
      [
        importRow({
          department: "Marketing Digital",
          location: "Lisboa",
          managerEmail: "nobody@cornelder.co.mz",
          roles: ["Astronauta"],
        }),
        importRow({ line: 3, email: "gone@cornelder.co.mz" }),
      ],
      lookups,
    );
    expect(row?.action).toBe("error");
    expect(row?.errors).toEqual([
      { field: "department", code: "unknown_department" },
      { field: "location", code: "unknown_location" },
      { field: "managerEmail", code: "unknown_manager" },
      { field: "roles", code: "unknown_role" },
    ]);
    expect(deleted?.errors).toEqual([{ field: "email", code: "deleted_account" }]);
  });

  it("only lets role administrators grant roles beyond Colaborador", () => {
    const rows = [importRow({ roles: ["Recursos Humanos"] })];
    expect(resolveImport(rows, lookups)[0]?.errors).toEqual([
      { field: "roles", code: "roles_forbidden" },
    ]);
    expect(resolveImport(rows, { ...lookups, canAssignRoles: true })[0]).toMatchObject({
      action: "create",
      roleKeys: ["employee", "hr"],
    });
  });

  it("refuses a person as their own manager", () => {
    const [row] = resolveImport(
      [importRow({ managerEmail: "new@cornelder.co.mz" })],
      lookups,
    );
    expect(row?.errors).toEqual([{ field: "managerEmail", code: "self_manager" }]);
  });
});
