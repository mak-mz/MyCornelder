import { describe, expect, it } from "vitest";
import { buildPrincipal } from "@/modules/authorization/policy";
import { documentAccessWhere, isAllowedDocumentType, safeFileName } from "./access";

const employee = buildPrincipal({
  userId: "u1",
  departmentId: "ops",
  locationId: null,
  roles: [{ key: "employee", departmentId: null, permissions: ["documents:view"] }],
});

describe("documentAccessWhere", () => {
  it("restricts ordinary employees to their audience rules", () => {
    const where = documentAccessWhere(employee) as { OR: unknown[] };
    expect(where.OR).toContainEqual({ accessRules: { none: {} } });
    expect(where.OR).toContainEqual({
      accessRules: { some: { type: "DEPARTMENT", departmentId: "ops" } },
    });
  });

  it("does not restrict document managers", () => {
    const manager = buildPrincipal({
      ...employee,
      roles: [
        {
          key: "document_manager",
          departmentId: null,
          permissions: ["documents:manage"],
        },
      ],
    });
    expect(documentAccessWhere(manager)).toEqual({});
  });
});

describe("isAllowedDocumentType", () => {
  it("accepts office documents and rejects executables", () => {
    expect(isAllowedDocumentType("application/pdf")).toBe(true);
    expect(isAllowedDocumentType("application/x-msdownload")).toBe(false);
    expect(isAllowedDocumentType("text/html")).toBe(false);
  });
});

describe("safeFileName", () => {
  it("removes path separators and control characters", () => {
    expect(safeFileName("../../etc/passwd\u0000.pdf")).toBe(".._.._etc_passwd.pdf");
  });

  it("falls back for empty names", () => {
    expect(safeFileName("   ")).toBe("document");
  });
});
