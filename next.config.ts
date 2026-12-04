import { execSync } from "node:child_process";
import type { NextConfig } from "next";
import packageJson from "./package.json" with { type: "json" };
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** Short commit of this build: Vercel provides it; locally ask git; else none. */
function buildCommit(): string {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (fromVercel) return fromVercel.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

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
  // The development badge sits bottom-left by default, on top of the sidebar's collapse button.
  devIndicators: { position: "bottom-right" },
  // Shown in the footer so support can tell which release a user is on.
  env: {
    NEXT_PUBLIC_APP_VERSION: packageJson.version,
    NEXT_PUBLIC_APP_COMMIT: buildCommit(),
  },
  // Self-contained server bundle for the Dockerfile; Vercel packages the app itself.
  output: process.env.VERCEL ? undefined : "standalone",
  // The QR routes read the centre logo from disk; bundle it with them.
  outputFileTracingIncludes: {
    "/api/cards/*/qr.svg": ["./public/brand/icon.png"],
    "/api/cards/*/qr.png": ["./public/brand/icon.png"],
  },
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
    return [
      { source: "/(.*)", headers: securityHeaders },
      // Public business cards: never in search results.
      {
        source: "/c/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
