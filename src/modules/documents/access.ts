import { type Principal, can } from "@/modules/authorization/policy";
import { type AudienceWhere, audienceWhere } from "@/modules/news/audience";

/** Managers see every document; everyone else only what the access rules allow. */
export function documentAccessWhere(
  principal: Principal,
): AudienceWhere | Record<string, never> {
  if (can(principal, "documents:manage")) return {};
  return audienceWhere(principal, { relation: "accessRules", withLocation: false });
}

export function canManageDocuments(principal: Principal): boolean {
  return can(principal, "documents:manage");
}

export function canUploadDocuments(principal: Principal): boolean {
  return can(principal, "documents:upload") || can(principal, "documents:manage");
}

export function canViewAccessLog(principal: Principal): boolean {
  return can(principal, "documents:view_access_log");
}

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "image/png",
  "image/jpeg",
]);

export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;

export function isAllowedDocumentType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.has(mimeType);
}

/** Strips path separators and control characters from a user-supplied file name. */
export function safeFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f]/g, "")
    .trim();
  return cleaned.slice(0, 180) || "document";
}
