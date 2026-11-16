import { z } from "zod";
import { requiredMaputoDateTime } from "@/lib/maputo-time";
import { ROLE_KEYS } from "@/modules/authorization/permissions";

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

const checkbox = z.preprocess((value) => value === "on" || value === true, z.boolean());

const multi = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.string().min(1)).max(50),
);

const optionalInt = z.preprocess(
  (value) => (value === undefined || value === "" ? null : value),
  z.coerce.number().int().min(1).max(100_000).nullable(),
);

export const eventSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(20_000),
    kind: z
      .enum(["MEETING", "TRAINING", "SOCIAL", "CORPORATE", "OTHER"])
      .default("OTHER"),
    startsAt: requiredMaputoDateTime(),
    endsAt: requiredMaputoDateTime(),
    isAllDay: checkbox,
    locationText: optionalText(200),
    locationId: optionalId,
    departmentId: optionalId,
    /** Optional CdM Pulse community hosting the event. */
    groupId: optionalId.optional().transform((value) => value ?? null),
    rsvpEnabled: checkbox,
    capacity: optionalInt,
    reminderMinutes: optionalInt,
    audienceMode: z.enum(["all", "department", "location", "role"]).default("all"),
    audienceDepartmentIds: multi,
    audienceLocationIds: multi,
    audienceRoleKeys: multi.pipe(z.array(z.enum(ROLE_KEYS as [string, ...string[]]))),
  })
  .refine((value) => value.endsAt >= value.startsAt, {
    message: "ends_before_starts",
    path: ["endsAt"],
  });

export type EventInput = z.infer<typeof eventSchema>;

export const rsvpSchema = z.object({
  eventId: z.string().min(1),
  status: z.enum(["GOING", "MAYBE", "DECLINED"]),
  note: optionalText(300).optional(),
});

export const eventStatusSchema = z.object({
  eventId: z.string().min(1),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
});

export const MAX_GALLERY_PHOTOS = 30;

export const galleryAddSchema = z.object({
  eventId: z.string().min(1),
  assetIds: z.array(z.string().min(1)).min(1).max(10),
});

export const attendanceSchema = z.object({
  eventId: z.string().min(1),
  userId: z.string().min(1),
  attended: z.boolean(),
});
