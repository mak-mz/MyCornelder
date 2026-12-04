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
