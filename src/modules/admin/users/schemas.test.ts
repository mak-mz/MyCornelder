import { describe, expect, it } from "vitest";
import { createUserSchema } from "./schemas";

const minimalForm = {
  email: "Nova.Pessoa@Cornelder.co.mz",
  firstName: "Nova",
  lastName: "Pessoa",
  roles: "employee",
};

describe("createUserSchema", () => {
  it("accepts a form without the fields that are only rendered conditionally", () => {
    // managedDepartmentId only exists when the department_manager role is ticked.
    const result = createUserSchema.safeParse(minimalForm);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      email: "nova.pessoa@cornelder.co.mz",
      roles: ["employee"],
      managedDepartmentId: null,
      departmentId: null,
      birthDate: null,
    });
  });

  it("turns empty optional inputs into null", () => {
    const result = createUserSchema.safeParse({
      ...minimalForm,
      departmentId: "",
      jobTitle: "  ",
      hireDate: "",
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      departmentId: null,
      jobTitle: null,
      hireDate: null,
    });
  });

  it("requires at least one role", () => {
    const result = createUserSchema.safeParse({
      email: minimalForm.email,
      firstName: minimalForm.firstName,
      lastName: minimalForm.lastName,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("role_required");
  });
});
