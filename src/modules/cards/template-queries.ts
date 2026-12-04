import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { AssignedTemplate } from "./template-designer";

/** Reads for the template pages (`/admin/cards/templates`). */

export function listTemplates() {
  return db.cardTemplate.findMany({
    select: {
      id: true,
      name: true,
      isDefault: true,
      archivedAt: true,
      updatedAt: true,
      department: { select: { name: true } },
      location: { select: { name: true } },
      _count: { select: { cards: true } },
    },
    orderBy: [
      { archivedAt: { sort: "asc", nulls: "first" } },
      { isDefault: "desc" },
      { name: "asc" },
    ],
  });
}

export type TemplateListRow = Awaited<ReturnType<typeof listTemplates>>[number];

/** Everything the designer edits, plus what the save checks (once per request). */
export const findTemplate = cache((id: string) =>
  db.cardTemplate.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      isDefault: true,
      departmentId: true,
      locationId: true,
      brand: true,
      fields: true,
      wallet: true,
      qr: true,
      version: true,
      archivedAt: true,
      _count: { select: { cards: true } },
    },
  }),
);

export type TemplateRecord = NonNullable<Awaited<ReturnType<typeof findTemplate>>>;

/**
 * Live templates and who they are for, to refuse a second one for the same
 * people. Pass the transaction when the answer guards a write.
 */
export function listAssignedTemplates(
  client: Prisma.TransactionClient = db,
): Promise<AssignedTemplate[]> {
  return client.cardTemplate.findMany({
    where: { archivedAt: null },
    select: { id: true, name: true, departmentId: true, locationId: true },
  });
}
