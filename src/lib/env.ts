import { z } from "zod";
import { resolveDatabaseUrls } from "./database-url";

/**
 * Server-side environment validation. Fails fast at startup when a required
 * variable is missing, so misconfiguration never surfaces as a runtime bug.
 */
const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url().optional(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  AUTH_URL: z.string().url().optional(),
  // Object storage (Supabase Storage). Optional: uploads are disabled until set.
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  // Origin printed in card QR codes and vCards; defaults to the request's origin.
  CARDS_PUBLIC_BASE_URL: z.string().url().optional(),
  // Google Wallet (CdM Cards). Both optional: the "Add to Google Wallet" button hides until set.
  GOOGLE_WALLET_ISSUER_ID: z
    .string()
    .regex(/^\d{1,30}$/, "GOOGLE_WALLET_ISSUER_ID must be the numeric issuer id")
    .optional(),
  // The service account's JSON key file, base64-encoded.
  GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: z.string().min(20).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function getEnv(): ServerEnv {
  if (cached) return cached;
  const { pooled, direct } = resolveDatabaseUrls();
  const parsed = serverEnvSchema.safeParse({
    ...process.env,
    DATABASE_URL: pooled,
    DIRECT_URL: direct,
  });
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = (): boolean => getEnv().NODE_ENV === "production";
