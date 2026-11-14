import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

export type AuditAction =
  | "auth.login.success"
  | "auth.login.failed"
  | "auth.login.locked"
  | "auth.login.rate_limited"
  | "auth.logout"
  | "auth.password.reset_requested"
  | "auth.password.reset_completed"
  | "user.create"
  | "user.update"
  | "user.status_change"
  | "role.assign"
  | "role.revoke"
  | "department.create"
  | "department.update"
  | (string & {});

export interface AuditInput {
  actorId?: string | null;
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Records an audit entry. Never throws: an audit failure must not break the
 * business action, but it is logged loudly so it is not silently lost.
 */
export async function writeAudit(input: AuditInput): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch (error: unknown) {
    logger.error("audit.write_failed", error, { action: input.action });
  }
}

/** Extracts the client IP and user agent from a request for audit purposes. */
export function requestMeta(request: Request | undefined): {
  ipAddress: string | null;
  userAgent: string | null;
} {
  if (!request) return { ipAddress: null, userAgent: null };
  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() ?? request.headers.get("x-real-ip");
  return { ipAddress: ipAddress ?? null, userAgent: request.headers.get("user-agent") };
}
