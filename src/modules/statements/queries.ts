import "server-only";
import { db } from "@/lib/db";
import { localize } from "@/modules/translations/service";
import type { StatementKind } from "./kinds";

export interface StatementView {
  id: string;
  kind: StatementKind;
  title: string;
  body: string;
  isActive: boolean;
  sortOrder: number;
}

const select = {
  id: true,
  kind: true,
  title: true,
  body: true,
  isActive: true,
  sortOrder: true,
} as const;

const order = [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }];

/** Mission, vision and values for the dashboard carousel, in the viewer's language. */
export async function listActiveStatements(): Promise<StatementView[]> {
  const rows = await db.companyStatement.findMany({
    where: { isActive: true },
    select,
    orderBy: order,
  });
  return localize("statement", rows);
}

/** Every statement, hidden ones included, as written (administration). */
export async function listAllStatements(): Promise<StatementView[]> {
  return db.companyStatement.findMany({ select, orderBy: order });
}
