import { Prisma } from "@/generated/prisma/client";
import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./db-errors";

describe("isUniqueViolation", () => {
  it("recognises Prisma's unique-constraint error", () => {
    const error = new Prisma.PrismaClientKnownRequestError("duplicate", {
      code: "P2002",
      clientVersion: "test",
    });
    expect(isUniqueViolation(error)).toBe(true);
  });

  it("ignores other database errors", () => {
    const error = new Prisma.PrismaClientKnownRequestError("missing", {
      code: "P2025",
      clientVersion: "test",
    });
    expect(isUniqueViolation(error)).toBe(false);
  });

  it("ignores values that are not errors", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation("P2002")).toBe(false);
    expect(isUniqueViolation(new Error("P2002"))).toBe(false);
  });
});
