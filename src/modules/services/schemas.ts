import { z } from "zod";
import { SERVICE_ICON_KEYS } from "@/components/services/service-icon";
import { ROLE_KEYS } from "@/modules/authorization/permissions";

const optionalId = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable();

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

const multi = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.string().min(1)).max(50),
);

/** Internal paths (`/documents`) or absolute http(s) URLs only. */
const urlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2000)
  .refine(
    (value) =>
      value.startsWith("/") && !value.startsWith("//")
        ? true
        : /^https?:\/\//i.test(value),
    "invalid_url",
  );

export const serviceLinkSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z
    .string()
    .trim()
    .max(300)
    .transform((value) => (value === "" ? null : value))
    .nullable(),
  icon: z.enum(SERVICE_ICON_KEYS as [string, ...string[]]).default("link"),
  url: urlSchema,
  isExternal: checkbox,
  categoryId: optionalId,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: checkbox,
  audienceMode: z.enum(["all", "department", "role"]).default("all"),
  audienceDepartmentIds: multi,
  audienceRoleKeys: multi.pipe(z.array(z.enum(ROLE_KEYS as [string, ...string[]]))),
});

export type ServiceLinkInput = z.infer<typeof serviceLinkSchema>;
