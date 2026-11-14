import { z } from "zod";
import { ROLE_KEYS } from "@/modules/authorization/permissions";
import { MAX_DOCUMENT_BYTES, isAllowedDocumentType } from "./access";

const optionalId = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable();

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

const optionalDate = z.preprocess(
  (value) =>
    value === undefined || (typeof value === "string" && value.trim() === "")
      ? null
      : value,
  z.coerce.date().nullable(),
);

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

const multi = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.string().min(1)).max(50),
);

export const fileSchema = z
  .custom<File>((value) => value instanceof File && value.size > 0, "file_required")
  .refine((file) => file.size <= MAX_DOCUMENT_BYTES, "file_too_large")
  .refine((file) => isAllowedDocumentType(file.type), "file_type");

export const documentMetaSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: optionalText(2000),
  folderId: optionalId,
  departmentId: optionalId,
  tags: z
    .string()
    .trim()
    .max(300)
    .default("")
    .transform((value) =>
      [
        ...new Set(
          value
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        ),
      ].slice(0, 10),
    ),
  requiresAcknowledge: checkbox,
  isSensitive: checkbox,
  effectiveDate: optionalDate,
  reviewDate: optionalDate,
  accessMode: z.enum(["all", "department", "role"]).default("all"),
  accessDepartmentIds: multi,
  accessRoleKeys: multi.pipe(z.array(z.enum(ROLE_KEYS as [string, ...string[]]))),
});

export type DocumentMetaInput = z.infer<typeof documentMetaSchema>;

export const createDocumentSchema = documentMetaSchema.extend({ file: fileSchema });

export const newVersionSchema = z.object({
  documentId: z.string().min(1),
  file: fileSchema,
  changeNote: optionalText(500),
});
