import { describe, expect, it } from "vitest";
import { brigadeSchema, readAssignments } from "./schemas";

describe("readAssignments", () => {
  it("reads one brigade per person and treats an empty choice as none", () => {
    // Arrange
    const form = new FormData();
    form.set("departmentId", "ops");
    form.set("brigade:ana", "b-a");
    form.set("brigade:rui", "");

    // Act
    const result = readAssignments(form);

    // Assert
    expect([...result]).toEqual([
      ["ana", "b-a"],
      ["rui", null],
    ]);
  });
});

describe("brigadeSchema", () => {
  it("requires a name and turns an empty chief into none", () => {
    expect(
      brigadeSchema.parse({ departmentId: "ops", name: " Brigada A ", leaderId: "" }),
    ).toEqual({
      departmentId: "ops",
      brigadeId: null,
      name: "Brigada A",
      leaderId: null,
    });
    expect(brigadeSchema.safeParse({ departmentId: "ops", name: " " }).success).toBe(
      false,
    );
  });
});
