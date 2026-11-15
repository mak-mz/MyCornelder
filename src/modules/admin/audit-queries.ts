import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type PageRequest, buildPageMeta } from "@/lib/pagination";

/** Top-level action families shown in the filter. */
export const AUDIT_CATEGORIES = [
  "auth",
  "user",
  "role",
  "department",
  "news",
  "document",
  "event",
  "service",
  "feedback",
  "recognition",
  "play",
  "settings",
] as const;

export interface AuditFilters {
  category?: string;
  actor?: string;
  from?: Date;
  to?: Date;
}

export async function listAuditEntries(filters: AuditFilters, page: PageRequest) {
  const actor = filters.actor?.trim();
  const where: Prisma.AuditLogWhereInput = {
    ...(filters.category ? { action: { startsWith: `${filters.category}.` } } : {}),
    ...(actor
      ? {
          actor: {
            OR: [
              { email: { contains: actor, mode: "insensitive" } },
              { profile: { displayName: { contains: actor, mode: "insensitive" } } },
            ],
          },
        }
      : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
        actor: { select: { email: true, profile: { select: { displayName: true } } } },
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.auditLog.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}
