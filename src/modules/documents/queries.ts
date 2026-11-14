import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";
import type { Principal } from "@/modules/authorization/policy";
import { documentAccessWhere } from "./access";

export interface DocumentFilters {
  q?: string;
  folderSlug?: string;
  departmentId?: string;
  includeArchived?: boolean;
}

const listSelect = {
  id: true,
  slug: true,
  title: true,
  description: true,
  requiresAcknowledge: true,
  isSensitive: true,
  effectiveDate: true,
  reviewDate: true,
  archivedAt: true,
  updatedAt: true,
  folder: { select: { slug: true, name: true } },
  department: { select: { slug: true, name: true } },
  versions: {
    select: {
      versionNumber: true,
      fileName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { versionNumber: "desc" },
    take: 1,
  },
} satisfies Prisma.DocumentSelect;

export type DocumentListRow = Prisma.DocumentGetPayload<{ select: typeof listSelect }>;

function baseWhere(
  principal: Principal,
  filters: DocumentFilters,
): Prisma.DocumentWhereInput {
  const q = filters.q?.trim();
  return {
    AND: [
      { deletedAt: null },
      filters.includeArchived ? {} : { archivedAt: null },
      documentAccessWhere(principal) as Prisma.DocumentWhereInput,
      filters.folderSlug ? { folder: { slug: filters.folderSlug } } : {},
      filters.departmentId ? { departmentId: filters.departmentId } : {},
      q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
              { tags: { some: { tag: { name: { contains: q, mode: "insensitive" } } } } },
            ],
          }
        : {},
    ],
  };
}

export async function listDocuments(
  principal: Principal,
  filters: DocumentFilters,
  page: PageRequest,
): Promise<Paginated<DocumentListRow>> {
  const where = baseWhere(principal, filters);
  const [items, total] = await Promise.all([
    db.document.findMany({
      where,
      select: listSelect,
      orderBy: { updatedAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.document.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}

export function listRecentDocuments(principal: Principal, take = 5) {
  return db.document.findMany({
    where: baseWhere(principal, {}),
    select: listSelect,
    orderBy: { updatedAt: "desc" },
    take,
  });
}

/** Mandatory documents the user has not yet acknowledged (for the latest version). */
export async function listPendingAcknowledgements(principal: Principal, take = 5) {
  const rows = await db.document.findMany({
    where: {
      ...baseWhere(principal, {}),
      requiresAcknowledge: true,
    },
    select: {
      id: true,
      slug: true,
      title: true,
      versions: {
        select: { versionNumber: true },
        orderBy: { versionNumber: "desc" },
        take: 1,
      },
      acknowledgements: {
        where: { userId: principal.userId },
        select: { versionNumber: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: take * 3,
  });
  return rows
    .filter((row) => {
      const latest = row.versions[0]?.versionNumber ?? 0;
      const acknowledged = row.acknowledgements[0]?.versionNumber ?? 0;
      return latest > acknowledged;
    })
    .slice(0, take)
    .map((row) => ({ id: row.id, slug: row.slug, title: row.title }));
}

export async function getDocumentBySlug(slug: string, principal: Principal) {
  return db.document.findFirst({
    where: {
      slug,
      deletedAt: null,
      ...(documentAccessWhere(principal) as Prisma.DocumentWhereInput),
    },
    select: {
      ...listSelect,
      ownerId: true,
      owner: { select: { profile: { select: { displayName: true } } } },
      tags: { select: { tag: { select: { slug: true, name: true } } } },
      versions: {
        select: {
          versionNumber: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          changeNote: true,
          createdAt: true,
          uploadedBy: { select: { profile: { select: { displayName: true } } } },
        },
        orderBy: { versionNumber: "desc" },
      },
      acknowledgements: {
        where: { userId: principal.userId },
        select: { versionNumber: true, acknowledgedAt: true },
      },
      _count: { select: { acknowledgements: true } },
    },
  });
}

export type DocumentDetail = NonNullable<Awaited<ReturnType<typeof getDocumentBySlug>>>;

export function listAccessLog(documentId: string, take = 50) {
  return db.documentAccessLog.findMany({
    where: { documentId },
    select: {
      id: true,
      action: true,
      createdAt: true,
      user: { select: { email: true, profile: { select: { displayName: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take,
  });
}

export async function getDocumentForManage(slug: string) {
  return db.document.findFirst({
    where: { slug, deletedAt: null },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      folderId: true,
      departmentId: true,
      requiresAcknowledge: true,
      isSensitive: true,
      effectiveDate: true,
      reviewDate: true,
      archivedAt: true,
      tags: { select: { tag: { select: { name: true } } } },
      accessRules: { select: { type: true, departmentId: true, roleKey: true } },
    },
  });
}

export function listFolders() {
  return db.folder.findMany({
    select: {
      id: true,
      slug: true,
      name: true,
      parentId: true,
      _count: { select: { documents: { where: { archivedAt: null, deletedAt: null } } } },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}
