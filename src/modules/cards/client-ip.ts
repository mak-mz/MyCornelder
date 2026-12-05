/**
 * The client's IP for rate limiting, from headers a client cannot forge:
 * Vercel's edge header, then `x-real-ip`, then the last `x-forwarded-for`
 * entry (added by the nearest proxy; the earlier ones come from the client).
 */
export function clientIp(headers: Headers): string | null {
  const edge = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (edge) return edge;
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const hops = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  return hops.at(-1) ?? null;
}
