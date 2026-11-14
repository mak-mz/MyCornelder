import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv, isProduction } from "@/lib/env";

/**
 * Single Prisma client per process. In development Next.js hot-reloads modules,
 * so the instance is cached on `globalThis` to avoid exhausting connections.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: getEnv().DATABASE_URL });
  return new PrismaClient({
    adapter,
    log: isProduction() ? ["error"] : ["warn", "error"],
  });
}

export const db: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (!isProduction()) {
  globalForPrisma.prisma = db;
}
