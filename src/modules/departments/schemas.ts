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

const optionalId = z
  .string()
  .trim()
  .max(40)
  .nullish()
  .transform((value) => (value ? value : null));

export const brigadeSchema = z.object({
  departmentId: z.string().min(1).max(40),
  brigadeId: optionalId,
  name: z.string().trim().min(1, "name_required").max(60),
  leaderId: optionalId,
});

export type BrigadeInput = z.infer<typeof brigadeSchema>;

/** Form fields named `brigade:<userId>` → the chosen brigade id, or null for none. */
export function readAssignments(formData: FormData): Map<string, string | null> {
  const assignments = new Map<string, string | null>();
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("brigade:") || typeof value !== "string") continue;
    assignments.set(key.slice("brigade:".length), value.trim() || null);
  }
  return assignments;
}
