/**
 * Runs first in `vercel-build`. Lists required environment variables that are
 * missing, by name only (never values), and which Vercel environment is
 * building, so a misconfigured project fails with a clear message.
 */
const REQUIRED = ["DATABASE_URL", "DIRECT_URL", "AUTH_SECRET"];
const RECOMMENDED = ["AUTH_URL", "AUTH_TRUST_HOST", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];

const isSet = (name) => (process.env[name] ?? "").trim() !== "";
const environment = process.env.VERCEL_ENV ?? "local";
const missing = REQUIRED.filter((name) => !isSet(name));
const optionalMissing = RECOMMENDED.filter((name) => !isSet(name));

console.log(`MyCornelder build: Vercel environment "${environment}".`);
if (optionalMissing.length > 0) {
  console.warn(`Not set (optional): ${optionalMissing.join(", ")}`);
}
if (missing.length > 0) {
  console.error(
    [
      `Missing required environment variables: ${missing.join(", ")}.`,
      `Add them in Vercel → Project → Settings → Environment Variables,`,
      `ticking the "${environment}" environment, then redeploy.`,
    ].join("\n"),
  );
  process.exit(1);
}
console.log("Required environment variables are present.");
