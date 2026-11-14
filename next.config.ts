import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Static security headers applied to every response. The Content-Security-
 * Policy is not here: it carries a per-request nonce, so `src/proxy.ts` sets it
 * (see `src/lib/security/csp.ts`).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  /**
   * Decision: Cache Components are disabled. Every intranet page is permission-
   * dependent and read from the session, so a static shell would add Suspense
   * constraints everywhere for little gain. Revisit for public/marketing pages.
   */
  cacheComponents: false,
  partialPrefetching: false,
  poweredByHeader: false,
  // Self-contained server bundle consumed by the Dockerfile.
  output: "standalone",
  experimental: {
    // Required for `forbidden()` / `unauthorized()` interrupts used by the DAL.
    authInterrupts: true,
    // Document uploads go through Server Actions (bucket limit is 50 MB).
    serverActions: { bodySizeLimit: "52mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
