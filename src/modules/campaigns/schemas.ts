import { z } from "zod";
import { maputoDateTimeSchema, requiredMaputoDateTime } from "@/lib/maputo-time";

export const CAMPAIGN_FREQUENCIES = ["once", "daily", "session"] as const;
export type CampaignFrequency = (typeof CAMPAIGN_FREQUENCIES)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

/** Internal path ("/news") or an https/http link; nothing else (no javascript:). */
const linkSchema = optionalText(500).refine(
  (value) =>
    value === null ||
    (value.startsWith("/") && !value.startsWith("//")) ||
    /^https?:\/\/[^\s]+$/i.test(value),
  { message: "invalid_url" },
);

export const campaignSchema = z
  .object({
    campaignId: optionalText(40),
    title: z.string().trim().min(3).max(120),
    body: optionalText(1000),
    mediaId: optionalText(40),
    ctaLabel: optionalText(40),
    ctaUrl: linkSchema,
    startsAt: requiredMaputoDateTime(),
    endsAt: maputoDateTimeSchema(false),
    frequency: z.enum(CAMPAIGN_FREQUENCIES),
    isActive: z.preprocess((value) => value === "on" || value === true, z.boolean()),
  })
  .refine((value) => !value.endsAt || value.endsAt > value.startsAt, {
    message: "ends_before_start",
    path: ["endsAt"],
  })
  .refine((value) => !value.ctaLabel === !value.ctaUrl, {
    message: "cta_incomplete",
    path: ["ctaUrl"],
  });

export type CampaignInput = z.infer<typeof campaignSchema>;
