import { z } from "zod";
import { ROLE_KEYS } from "@/modules/authorization/permissions";

/**
 * Optional inputs arrive as "" when left blank, or not at all when the field is
 * only rendered conditionally (e.g. managedDepartmentId). Both become null.
 */
const optionalId = z
  .string()
  .trim()
  .nullish()
  .transform((value) => (value ? value : null));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const optionalDate = z.preprocess(
  (value) =>
    value === undefined || (typeof value === "string" && value.trim() === "")
      ? null
      : value,
  z.coerce.date().nullable(),
);

const roleList = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.enum(ROLE_KEYS as [string, ...string[]])).min(1, "role_required"),
);

const userFields = {
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  jobTitle: optionalText(120),
  employeeNo: optionalText(30),
  departmentId: optionalId,
  locationId: optionalId,
  managerId: optionalId,
  phoneExt: optionalText(10),
  birthDate: optionalDate,
  hireDate: optionalDate,
  roles: roleList,
  /** Scope for the department_manager role. */
  managedDepartmentId: optionalId,
};

export const createUserSchema = z.object({
  ...userFields,
  email: z.string().trim().toLowerCase().email().max(254),
});

export const updateUserSchema = z.object({
  ...userFields,
  userId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED", "DEACTIVATED"]),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
