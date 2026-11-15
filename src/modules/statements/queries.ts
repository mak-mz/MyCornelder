import "server-only";
import { db } from "@/lib/db";
import { mediaUrl } from "@/lib/media";
import { localize } from "@/modules/translations/service";
import type { StatementKind } from "./kinds";

export interface StatementView {
  id: string;
  kind: StatementKind;
  title: string;
  body: string;
  isActive: boolean;
  sortOrder: number;
  /** Poster beside the text, or null for the plain blue layout. */
  mediaId: string | null;
  imageUrl: string | null;
}

const select = {
  id: true,
  kind: true,
  title: true,
  body: true,
  isActive: true,
  sortOrder: true,
  mediaId: true,
} as const;

function withImage<T extends { mediaId: string | null }>(
  row: T,
): T & { imageUrl: string | null } {
  return { ...row, imageUrl: row.mediaId ? mediaUrl(row.mediaId) : null };
}

const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];

/** Mission, vision and values for the dashboard carousel, in the viewer's language. */
export async function listActiveStatements(): Promise<StatementView[]> {
  const rows = await db.companyStatement.findMany({
    where: { isActive: true },
    select,
    orderBy: order,
  });
  return (await localize("statement", rows)).map(withImage);
}

/** Every statement, hidden ones included, as written (administration). */
export async function listAllStatements(): Promise<StatementView[]> {
  const rows = await db.companyStatement.findMany({ select, orderBy: order });
  return rows.map(withImage);
}
