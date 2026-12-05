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
  // Apple Wallet (CdM Cards). All optional: "Add to Apple Wallet" hides until set.
  APPLE_PASS_TYPE_ID: z
    .string()
    .regex(/^pass\.[A-Za-z0-9.-]+$/, "APPLE_PASS_TYPE_ID must look like pass.mz.co.cornelder.card")
    .optional(),
  APPLE_TEAM_ID: z
    .string()
    .regex(/^[A-Z0-9]{10}$/, "APPLE_TEAM_ID must be the 10-character team id")
    .optional(),
  // PEM files, base64-encoded: the pass type certificate, its key and Apple's WWDR G4.
  APPLE_PASS_CERT_PEM: z.string().min(20).optional(),
  APPLE_PASS_KEY_PEM: z.string().min(20).optional(),
  APPLE_PASS_KEY_PASSPHRASE: z.string().min(1).optional(),
  APPLE_WWDR_CERT_PEM: z.string().min(20).optional(),
  // Derives each pass's web service token; changing it locks out passes already added.
  CARDS_PASS_TOKEN_SECRET: z
    .string()
    .min(32, "CARDS_PASS_TOKEN_SECRET must be at least 32 characters")
    .optional(),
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
