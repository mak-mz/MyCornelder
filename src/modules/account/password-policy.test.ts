import { describe, expect, it } from "vitest";
import { changePasswordSchema, passwordPolicyViolations } from "./password-policy";

describe("passwordPolicyViolations", () => {
  it("accepts a strong password", () => {
    expect(
      passwordPolicyViolations("Porto-da-Beira-2026", "ana.machava@cdm.co.mz"),
    ).toEqual([]);
  });

  it("reports every failed rule", () => {
    expect(passwordPolicyViolations("short", "x@y.z")).toEqual([
      "too_short",
      "mixed_case",
      "digit",
    ]);
  });

  it("rejects passwords that contain the e-mail name", () => {
    expect(passwordPolicyViolations("Machava-2026!x", "machava@cdm.co.mz")).toContain(
      "contains_email",
    );
  });
});

describe("changePasswordSchema", () => {
  it("requires the confirmation to match", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "Old-Password-1",
      newPassword: "New-Password-2",
      confirmPassword: "New-Password-3",
    });
    expect(result.success).toBe(false);
  });

  it("rejects reusing the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "Same-Password-1",
      newPassword: "Same-Password-1",
      confirmPassword: "Same-Password-1",
    });
    expect(result.success).toBe(false);
  });
});
