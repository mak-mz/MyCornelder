/**
 * Database connection strings. The project's own names win; otherwise the names
 * set by Vercel's Supabase integration are used, so connecting the integration
 * is enough to deploy.
 *
 * - pooled: application queries, through Supabase's transaction pooler
 * - direct: `prisma migrate` and the seed, which need a session connection
 */
export interface DatabaseUrls {
  pooled: string | undefined;
  direct: string | undefined;
}

type Env = Record<string, string | undefined>;

function firstSet(env: Env, names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

/**
 * node-postgres treats `sslmode=require` as full certificate verification,
 * which fails against Supabase's pooler chain. `uselibpqcompat=true` restores
 * the libpq meaning: encrypted, as the connection string asks.
 */
function withLibpqSsl(url: string | undefined): string | undefined {
  if (!url) return url;
  try {
    const parsed = new URL(url);
    const mode = parsed.searchParams.get("sslmode");
    if (mode && !parsed.searchParams.has("uselibpqcompat")) {
      parsed.searchParams.set("uselibpqcompat", "true");
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

export function resolveDatabaseUrls(env: Env = process.env): DatabaseUrls {
  return {
    pooled: withLibpqSsl(
      firstSet(env, ["DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL"]),
    ),
    direct: firstSet(env, ["DIRECT_URL", "POSTGRES_URL_NON_POOLING"]),
  };
}
