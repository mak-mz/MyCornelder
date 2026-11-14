import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv, isProduction } from "@/lib/env";

/**
 * Single Prisma client per process. In development Next.js hot-reloads modules,
 * so the instance is cached on `globalThis` to avoid exhausting connections.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Serverless functions (Vercel) run many small instances, each with its own
 * pool, behind Supabase's transaction pooler: keep each pool small.
 */
const POOL_SIZE = process.env.VERCEL ? 3 : 10;

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: getEnv().DATABASE_URL,
    max: POOL_SIZE,
  });
  return new PrismaClient({
    adapter,
    log: isProduction() ? ["error"] : ["warn", "error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

// Reused across hot reloads in development and across requests on a warm
// serverless instance.
globalForPrisma.prisma = db;
