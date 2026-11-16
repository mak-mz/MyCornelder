import type { Browser, Page } from "@playwright/test";
import { expect, passWelcome } from "./helpers";
import { type TestEmployee, withDb } from "./play-db";

/** Shared steps for the CdM Pulse e2e suites (not a test file). */

/** Signs a throw-away employee in, in a fresh browser context. */
export async function signInAs(browser: Browser, employee: TestEmployee): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: "pt-PT",
    timezoneId: "Africa/Maputo",
  });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(employee.email);
  await page.getByLabel("Palavra-passe").fill(employee.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await passWelcome(page);
  await expect(page).toHaveURL("/");
  return page;
}

/**
 * Hard-deletes everything Pulse holds for the given users (posts cascade to
 * media links, comments, reactions, mentions and reports), plus groups.
 * Runs before the generic employee cleanup, which removes the users.
 */
export async function cleanupPulse(userIds: string[], groupIds: string[]): Promise<void> {
  await withDb(async (client) => {
    // Reports notify the real moderators ("new report"): remove those notices,
    // timed by the database clock from the first report these users made.
    await client.query(
      `DELETE FROM "Notification"
       WHERE "type" = 'SYSTEM' AND "href" = '/admin/pulse'
         AND "createdAt" >= (SELECT min("createdAt") FROM "PulseReport"
                             WHERE "reporterId" = ANY($1::text[]))`,
      [userIds],
    );
    await client.query(`DELETE FROM "PulseReport" WHERE "reporterId" = ANY($1::text[])`, [
      userIds,
    ]);
    await client.query(`DELETE FROM "PulsePost" WHERE "authorId" = ANY($1::text[])`, [
      userIds,
    ]);
    await client.query(`DELETE FROM "PulseGroup" WHERE "id" = ANY($1::text[])`, [
      groupIds,
    ]);
    await client.query(
      `DELETE FROM "AuditLog" WHERE "entityType" IN ('PulsePost', 'PulseComment', 'PulseReport')
         AND "actorId" = ANY($1::text[])`,
      [userIds],
    );
  });
}
