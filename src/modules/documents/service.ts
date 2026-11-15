import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { slugify, uniqueSlug } from "@/lib/slug";
import { createSignedDownloadUrl, uploadObject } from "@/lib/storage";
import { ForbiddenError, type Principal } from "@/modules/authorization/policy";
import {
  canManageDocuments,
  canUploadDocuments,
  documentAccessWhere,
  safeFileName,
} from "./access";
import { audienceSelectionFromRows } from "@/modules/news/audience";
import { notifyAudience } from "@/modules/notifications/service";
import type { DocumentMetaInput } from "./schemas";
import { translateAfterSave } from "@/modules/translations/service";

const BUCKET = "documents" as const;

async function resolveSlug(title: string, currentId?: string): Promise<string> {
  const base = slugify(title);
  const conflicts = await db.document.findMany({
    where: {
      slug: { startsWith: base },
      ...(currentId ? { id: { not: currentId } } : {}),
    },
    select: { slug: true },
  });
  return uniqueSlug(base, new Set(conflicts.map((row) => row.slug)));
}

async function resolveTagIds(names: string[]): Promise<string[]> {
  const tags = await Promise.all(
    names.map((name) =>
      db.tag.upsert({
        where: { slug: slugify(name) },
        update: {},
        create: { slug: slugify(name), name },
        select: { id: true },
      }),
    ),
  );
  return tags.map((tag) => tag.id);
}

function accessRuleRows(input: DocumentMetaInput) {
  switch (input.accessMode) {
    case "department":
      return input.accessDepartmentIds.map((departmentId) => ({
        type: "DEPARTMENT" as const,
        departmentId,
      }));
    case "role":
      return input.accessRoleKeys.map((roleKey) => ({ type: "ROLE" as const, roleKey }));
    default:
      return [];
  }
}

function metaData(input: DocumentMetaInput) {
  return {
    title: input.title,
    description: input.description,
    folderId: input.folderId,
    departmentId: input.departmentId,
    requiresAcknowledge: input.requiresAcknowledge,
    isSensitive: input.isSensitive,
    effectiveDate: input.effectiveDate,
    reviewDate: input.reviewDate,
  };
}

interface StoredFile {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string;
}

async function storeFile(
  documentId: string,
  version: number,
  file: File,
): Promise<StoredFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checksum = createHash("sha256").update(bytes).digest("hex");
  const fileName = safeFileName(file.name);
  const storageKey = `${documentId}/v${version}/${fileName}`;
  await uploadObject(BUCKET, storageKey, bytes, file.type);
  return { storageKey, fileName, mimeType: file.type, sizeBytes: file.size, checksum };
}

export async function createDocument(
  principal: Principal,
  input: DocumentMetaInput,
  file: File,
): Promise<string> {
  if (!canUploadDocuments(principal)) throw new ForbiddenError("documents:upload");

  const [slug, tagIds] = await Promise.all([
    resolveSlug(input.title),
    resolveTagIds(input.tags),
  ]);
  const document = await db.document.create({
    data: {
      ...metaData(input),
      slug,
      ownerId: principal.userId,
      tags: { create: tagIds.map((tagId) => ({ tagId })) },
      accessRules: { create: accessRuleRows(input) },
    },
    select: { id: true },
  });

  translateAfterSave("document", document.id);
  const stored = await storeFile(document.id, 1, file);
  await db.documentVersion.create({
    data: {
      ...stored,
      documentId: document.id,
      versionNumber: 1,
      uploadedById: principal.userId,
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "document.create",
    entityType: "Document",
    entityId: document.id,
    metadata: { fileName: stored.fileName, sizeBytes: stored.sizeBytes },
  });
  await requestAcknowledgements(document.id, principal.userId);
  return document.id;
}

/** Notifies the document's audience when a mandatory policy needs (re)confirming. */
async function requestAcknowledgements(
  documentId: string,
  actorId: string,
): Promise<void> {
  const document = await db.document.findUnique({
    where: { id: documentId },
    select: {
      slug: true,
      title: true,
      requiresAcknowledge: true,
      archivedAt: true,
      accessRules: { select: { type: true, departmentId: true, roleKey: true } },
    },
  });
  if (!document?.requiresAcknowledge || document.archivedAt) return;
  await notifyAudience(
    audienceSelectionFromRows(
      document.accessRules.map((rule) => ({ ...rule, locationId: null })),
    ),
    {
      type: "DOCUMENT_ACK_REQUEST",
      title: document.title,
      href: `/documents/${document.slug}`,
    },
    actorId,
  );
}

export async function updateDocumentMeta(
  principal: Principal,
  documentId: string,
  input: DocumentMetaInput,
): Promise<string> {
  if (!canManageDocuments(principal)) throw new ForbiddenError("documents:manage");
  const existing = await db.document.findFirst({
    where: { id: documentId, deletedAt: null },
    select: { title: true, slug: true },
  });
  if (!existing) throw new Error("Document not found");

  const slug =
    existing.title === input.title
      ? existing.slug
      : await resolveSlug(input.title, documentId);
  const tagIds = await resolveTagIds(input.tags);
  await db.$transaction([
    db.documentTag.deleteMany({ where: { documentId } }),
    db.documentAccessRule.deleteMany({ where: { documentId } }),
    db.document.update({
      where: { id: documentId },
      data: {
        ...metaData(input),
        slug,
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
        accessRules: { create: accessRuleRows(input) },
      },
    }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "document.update",
    entityType: "Document",
    entityId: documentId,
  });
  translateAfterSave("document", documentId);
  return slug;
}

export async function addDocumentVersion(
  principal: Principal,
  documentId: string,
  file: File,
  changeNote: string | null,
): Promise<number> {
  if (!canUploadDocuments(principal)) throw new ForbiddenError("documents:upload");
  const latest = await db.documentVersion.findFirst({
    where: { documentId },
    orderBy: { versionNumber: "desc" },
    select: { versionNumber: true },
  });
  const versionNumber = (latest?.versionNumber ?? 0) + 1;
  const stored = await storeFile(documentId, versionNumber, file);
  await db.$transaction([
    db.documentVersion.create({
      data: {
        ...stored,
        documentId,
        versionNumber,
        changeNote,
        uploadedById: principal.userId,
      },
    }),
    db.document.update({ where: { id: documentId }, data: { updatedAt: new Date() } }),
  ]);
  await writeAudit({
    actorId: principal.userId,
    action: "document.version",
    entityType: "Document",
    entityId: documentId,
    metadata: { versionNumber, fileName: stored.fileName },
  });
  await requestAcknowledgements(documentId, principal.userId);
  return versionNumber;
}

export async function setDocumentArchived(
  principal: Principal,
  documentId: string,
  archived: boolean,
): Promise<void> {
  if (!canManageDocuments(principal)) throw new ForbiddenError("documents:manage");
  await db.document.update({
    where: { id: documentId },
    data: { archivedAt: archived ? new Date() : null },
  });
  await writeAudit({
    actorId: principal.userId,
    action: archived ? "document.archive" : "document.unarchive",
    entityType: "Document",
    entityId: documentId,
  });
}

export async function acknowledgeDocument(
  principal: Principal,
  documentId: string,
): Promise<void> {
  const document = await db.document.findFirst({
    where: {
      id: documentId,
      deletedAt: null,
      ...(documentAccessWhere(principal) as Prisma.DocumentWhereInput),
    },
    select: {
      versions: {
        select: { versionNumber: true },
        orderBy: { versionNumber: "desc" },
        take: 1,
      },
    },
  });
  if (!document) throw new ForbiddenError("documents:view");
  const versionNumber = document.versions[0]?.versionNumber ?? 1;
  await db.documentAcknowledgement.upsert({
    where: { documentId_userId: { documentId, userId: principal.userId } },
    update: { versionNumber, acknowledgedAt: new Date() },
    create: { documentId, userId: principal.userId, versionNumber },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "document.acknowledge",
    entityType: "Document",
    entityId: documentId,
    metadata: { versionNumber },
  });
}

/**
 * The only path to a file: checks access rules server-side, logs the access
 * for sensitive documents and returns a short-lived signed URL.
 */
export async function issueDownloadUrl(
  principal: Principal,
  slug: string,
  versionNumber: number | null,
  ipAddress: string | null,
): Promise<string | null> {
  const document = await db.document.findFirst({
    where: {
      slug,
      deletedAt: null,
      ...(documentAccessWhere(principal) as Prisma.DocumentWhereInput),
    },
    select: {
      id: true,
      isSensitive: true,
      versions: {
        where: versionNumber ? { versionNumber } : undefined,
        select: { storageKey: true, fileName: true },
        orderBy: { versionNumber: "desc" },
        take: 1,
      },
    },
  });
  const version = document?.versions[0];
  if (!document || !version) return null;

  if (document.isSensitive) {
    await db.documentAccessLog.create({
      data: {
        documentId: document.id,
        userId: principal.userId,
        action: "DOWNLOAD",
        ipAddress,
      },
    });
  }
  return createSignedDownloadUrl(BUCKET, version.storageKey, version.fileName);
}
