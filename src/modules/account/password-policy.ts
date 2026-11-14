import { z } from "zod";

export const PASSWORD_MIN_LENGTH = 10;

/** Returns the policy rules a candidate password violates (empty = acceptable). */
export function passwordPolicyViolations(password: string, email: string): string[] {
  const violations: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) violations.push("too_short");
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) violations.push("mixed_case");
  if (!/[0-9]/.test(password)) violations.push("digit");
  const localPart = email.split("@")[0]?.toLowerCase() ?? "";
  if (localPart.length >= 3 && password.toLowerCase().includes(localPart)) {
    violations.push("contains_email");
  }
  return violations;
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(256),
    newPassword: z.string().min(1).max(256),
    confirmPassword: z.string().min(1).max(256),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "mismatch",
    path: ["confirmPassword"],
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    message: "same_as_current",
    path: ["newPassword"],
  });
