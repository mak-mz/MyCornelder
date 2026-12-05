import { randomUUID } from "node:crypto";
import type pg from "pg";
import { withDb } from "./play-db";

/**
 * Direct database access for the CdM Cards e2e suite: throw-away employees
 * with one active and one draft card. `cleanupCards` removes them.
 *
 * The suite turns the `cards.enabled` switch on and leaves it on: the desktop
 * and mobile projects run at the same time, so restoring it after one of them
 * would switch the module off under the other.
 */

export interface TestCards {
  userId: string;
  draftUserId: string;
  displayName: string;
  activeSlug: string;
  draftSlug: string;
}

const DEFAULT_TEMPLATE_ID = "cardtpl_default";

async function insertEmployee(
  client: pg.Client,
  id: string,
  firstName: string,
  lastName: string,
): Promise<void> {
  await client.query(
    `INSERT INTO "User" ("id", "email", "passwordHash", "status", "updatedAt")
     VALUES ($1, $2, 'not-a-login', 'ACTIVE', now())`,
    [id, `${id}@e2e.cornelder.test`],
  );
  await client.query(
    `INSERT INTO "EmployeeProfile"
       ("id", "userId", "firstName", "lastName", "displayName", "jobTitle", "updatedAt")
     VALUES ($1, $1, $2, $3, $4, 'Técnico de Testes', now())`,
    [id, firstName, lastName, `${firstName} ${lastName}`],
  );
}

export async function createTestCards(marker: string): Promise<TestCards> {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const userId = `e2ecard${suffix}`;
  const draftUserId = `e2ecardd${suffix}`;
  const activeSlug = `joao-nhauca-${marker}-${suffix}`;
  const draftSlug = `rascunho-${marker}-${suffix}`;

  // One transaction, so a failed setup leaves nothing behind.
  await withDb(async (client) => {
    await client.query("BEGIN");
    try {
      await insertCards(client, { userId, draftUserId, activeSlug, draftSlug });
      await client.query("COMMIT");
    } catch (error: unknown) {
      await client.query("ROLLBACK");
      throw error;
    }
  });

  return { userId, draftUserId, displayName: "João Nhaúca", activeSlug, draftSlug };
}

async function insertCards(
  client: pg.Client,
  ids: Omit<TestCards, "displayName">,
): Promise<void> {
  const { userId, draftUserId, activeSlug, draftSlug } = ids;
  await client.query(
    `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('cards.enabled', 'true', now())
       ON CONFLICT (key) DO UPDATE SET value = 'true', "updatedAt" = now()`,
  );
  await insertEmployee(client, userId, "João", "Nhaúca");
  await insertEmployee(client, draftUserId, "Rascunho", "Teste");
  await client.query(
    `INSERT INTO "BusinessCard"
         ("id", "userId", "templateId", "slug", "status", "publishConsentAt",
          "appleSerial", "updatedAt")
       VALUES ($1, $1, $3, $4, 'ACTIVE', now(), 'serial-' || $1, now()),
              ($2, $2, $3, $5, 'DRAFT', NULL, 'serial-' || $2, now())`,
    [userId, draftUserId, DEFAULT_TEMPLATE_ID, activeSlug, draftSlug],
  );
}

export async function cleanupCards(cards: TestCards): Promise<void> {
  await withDb(async (client) => {
    const users = [cards.userId, cards.draftUserId];
    await client.query(`DELETE FROM "BusinessCard" WHERE "userId" = ANY($1)`, [users]);
    await client.query(`DELETE FROM "EmployeeProfile" WHERE "userId" = ANY($1)`, [users]);
    await client.query(`DELETE FROM "User" WHERE "id" = ANY($1)`, [users]);
  });
}

/** A draft card for an employee who can sign in (`createTestEmployee`). */
export async function createDraftCard(userId: string, slug: string): Promise<void> {
  await withDb((client) =>
    client.query(
      `INSERT INTO "BusinessCard"
         ("id", "userId", "templateId", "slug", "status", "appleSerial", "updatedAt")
       VALUES ($1, $1, $2, $3, 'DRAFT', 'serial-' || $1, now())`,
      [userId, DEFAULT_TEMPLATE_ID, slug],
    ),
  );
}

/** Audit actions recorded for the card, oldest first. */
export async function cardAuditActions(cardId: string): Promise<string[]> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT "action" FROM "AuditLog" WHERE "entityId" = $1 ORDER BY "createdAt"`,
      [cardId],
    );
    return result.rows.map((row: { action: string }) => row.action);
  });
}

export interface CardRow {
  id: string;
  userId: string | null;
  slug: string;
  status: string;
}

/** A card by id, or the holder's current card by user id. */
export async function findCard(
  where: { id: string } | { userId: string },
): Promise<CardRow | null> {
  const [column, value] = "id" in where ? ['"id"', where.id] : ['"userId"', where.userId];
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT "id", "userId", "slug", "status" FROM "BusinessCard" WHERE ${column} = $1`,
      [value],
    );
    return (result.rows[0] as CardRow | undefined) ?? null;
  });
}

/** Removes cards by id with their audit entries (reissued cards have no holder). */
export async function removeCards(cardIds: readonly string[]): Promise<void> {
  await withDb(async (client) => {
    await client.query(`DELETE FROM "AuditLog" WHERE "entityId" = ANY($1)`, [cardIds]);
    await client.query(`DELETE FROM "BusinessCard" WHERE "id" = ANY($1)`, [cardIds]);
  });
}

/** Removes the card, its audit entries and the employee. */
export async function removeCardHolder(userId: string): Promise<void> {
  await withDb(async (client) => {
    await client.query(`DELETE FROM "AuditLog" WHERE "entityId" = $1 OR "actorId" = $1`, [
      userId,
    ]);
    await client.query(`DELETE FROM "BusinessCard" WHERE "userId" = $1`, [userId]);
    await client.query(`DELETE FROM "User" WHERE "id" = $1`, [userId]);
  });
}
