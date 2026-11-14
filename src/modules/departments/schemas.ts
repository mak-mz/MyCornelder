import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

export const updateDepartmentSchema = z.object({
  departmentId: z.string().min(1),
  description: optionalText(2000),
  email: z
    .string()
    .trim()
    .max(254)
    .transform((value) => (value === "" ? null : value.toLowerCase()))
    .pipe(z.string().email().nullable()),
  phoneExt: optionalText(10),
});

export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
