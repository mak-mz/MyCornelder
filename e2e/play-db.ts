import { randomBytes, randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import pg from "pg";

/**
 * Direct database access for the CdM Play e2e suite: creates a throw-away
 * employee and removes everything the suite created. Not a test file.
 */

function connectionString(): string {
  const raw = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL not set");
  const url = new URL(raw);
  if (url.searchParams.get("sslmode") && !url.searchParams.has("uselibpqcompat")) {
    url.searchParams.set("uselibpqcompat", "true");
  }
  return url.toString();
}

export async function withDb<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: connectionString() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

export interface TestEmployee {
  id: string;
  email: string;
  password: string;
  displayName: string;
}

/** An active employee with only the base "employee" role. */
export async function createTestEmployee(marker: string): Promise<TestEmployee> {
  const id = `e2eplay${randomUUID().replaceAll("-", "").slice(0, 18)}`;
  const email = `${id}@e2e.cornelder.test`;
  const password = `E2e-${randomBytes(9).toString("base64url")}`;
  const displayName = `Teste Play ${marker}`;
  const passwordHash = await hash(password, {
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1,
  });
  await withDb(async (client) => {
    await client.query(
      `INSERT INTO "User" ("id", "email", "passwordHash", "status", "updatedAt")
       VALUES ($1, $2, $3, 'ACTIVE', CURRENT_TIMESTAMP)`,
      [id, email, passwordHash],
    );
    await client.query(
      `INSERT INTO "EmployeeProfile" ("id", "userId", "firstName", "lastName", "displayName", "updatedAt")
       VALUES ($1, $2, 'Teste', $3, $4, CURRENT_TIMESTAMP)`,
      [`${id}p`, id, `Play ${marker}`, displayName],
    );
    await client.query(
      `INSERT INTO "UserRole" ("id", "userId", "roleId")
       SELECT $1, $2, "id" FROM "Role" WHERE "key" = 'employee'`,
      [`${id}r`, id],
    );
  });
  return { id, email, password, displayName };
}

/** A published, already announced participation challenge (no notification spam). */
export async function createParticipationChallenge(
  marker: string,
): Promise<{ id: string; slug: string; title: string }> {
  const id = `e2eplaych${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const title = `E2E Doação de sangue ${marker}`;
  const slug = `e2e-doacao-${marker}`;
  await withDb((client) =>
    client.query(
      `INSERT INTO "gamification_challenges"
         ("id", "slug", "title", "description", "categoryId", "type", "validationMethod", "scoringRuleId",
          "xpReward", "startsAt", "endsAt", "publication", "publishedAt", "announcedAt", "reminderSentAt", "updatedAt")
       VALUES ($1, $2, $3, 'Participe na campanha de doação de sangue do Porto Saudável.', 'play_cat_health',
          'PARTICIPATION', 'APPROVAL', 'play_rule_blood', 150, now() - interval '1 hour', now() + interval '7 days',
          'PUBLISHED', now(), now(), now(), now())`,
      [id, slug, title],
    ),
  );
  return { id, slug, title };
}

export async function challengeByTitle(
  title: string,
): Promise<{ id: string; slug: string } | null> {
  return withDb(async (client) => {
    const result = await client.query<{ id: string; slug: string }>(
      `SELECT "id", "slug" FROM "gamification_challenges" WHERE "title" = $1`,
      [title],
    );
    return result.rows[0] ?? null;
  });
}

/** Marks a challenge as announced and reminded so the suite never notifies real staff. */
export async function silenceChallenge(id: string): Promise<void> {
  await withDb((client) =>
    client.query(
      `UPDATE "gamification_challenges" SET "announcedAt" = now(), "reminderSentAt" = now() WHERE "id" = $1`,
      [id],
    ),
  );
}

export async function ledgerFor(userId: string) {
  return withDb(async (client) => {
    const entries = await client.query<{
      id: string;
      points: number;
      source: string;
      participationId: string | null;
    }>(
      `SELECT "id", "points", "source", "participationId" FROM "gamification_points"
       WHERE "userId" = $1 ORDER BY "createdAt"`,
      [userId],
    );
    const profile = await client.query<{ totalXp: number; currentLevelOrder: number }>(
      `SELECT "totalXp", "currentLevelOrder" FROM "gamification_profiles" WHERE "userId" = $1`,
      [userId],
    );
    const badges = await client.query<{ slug: string }>(
      `SELECT b."slug" FROM "gamification_user_badges" ub
       JOIN "gamification_badges" b ON b."id" = ub."badgeId" WHERE ub."userId" = $1`,
      [userId],
    );
    return {
      entries: entries.rows,
      profile: profile.rows[0] ?? null,
      badges: badges.rows.map((row) => row.slug),
    };
  });
}

/** Removes the test employee, the suite's challenges and every trace they left. */
export async function cleanup(
  marker: string,
  userId: string | null,
  challengeIds: string[],
  since: Date,
): Promise<void> {
  await withDb(async (client) => {
    const like = `%${marker}%`;
    // Report exports have no entity; remove the ones this run made.
    await client.query(
      `DELETE FROM "AuditLog" WHERE "action" = 'play.report.export' AND "createdAt" >= $1`,
      [since],
    );
    await client.query(
      `DELETE FROM "Notification" WHERE "title" LIKE $1 OR "body" LIKE $1`,
      [like],
    );
    await client.query(
      `DELETE FROM "AuditLog"
       WHERE "entityId" = ANY($1::text[])
          OR ($2::text IS NOT NULL
              AND ("actorId" = $2 OR "entityId" = $2 OR "metadata"->>'targetUserId' = $2))`,
      [challengeIds, userId],
    );
    await client.query(
      `DELETE FROM "gamification_points" WHERE "challengeId" = ANY($1::text[])`,
      [challengeIds],
    );
    if (userId) {
      await client.query(`DELETE FROM "gamification_points" WHERE "userId" = $1`, [
        userId,
      ]);
      await client.query(`DELETE FROM "MediaAsset" WHERE "uploadedById" = $1`, [userId]);
    }
    await client.query(
      `DELETE FROM "gamification_challenges" WHERE "id" = ANY($1::text[])`,
      [challengeIds],
    );
    // Cascades: profile, participations, attempts, badges, notifications, roles.
    if (userId) await client.query(`DELETE FROM "User" WHERE "id" = $1`, [userId]);
  });
}
