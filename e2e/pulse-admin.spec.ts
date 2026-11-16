import type { Page } from "@playwright/test";
import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import { type TestEmployee, cleanup, createTestEmployee, withDb } from "./play-db";
import { cleanupPulse, signInAs } from "./pulse-helpers";

/**
 * CdM Pulse — Phase 5 (administration): access to the administration,
 * moderation of reported posts and comments, community restore, statistics
 * with CSV export, and the daily points caps. Two throw-away employees post
 * and report; the administrator moderates. The caps setting is put back to
 * exactly what it was, and everything created is deleted.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

function letters(length: number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz";
  return Array.from({ length }, () => abc[Math.floor(Math.random() * abc.length)]).join(
    "",
  );
}

const MARKER = `Adm${letters(8)}`;
const POST = `Publicação para moderar ${MARKER} com texto suficiente`;
const CAPPED_POST = `Segunda publicação ${MARKER} já sem pontos no dia de hoje`;
const COMMENT = `Comentário inofensivo ${MARKER}`;
const GROUP_ID = `pgrp_${MARKER}`;
const CAPS_KEY = "play.activity.dailyCaps";
/** Compared in SQL as UTC: the createdAt columns are UTC timestamps without a zone. */
const STARTED_AT = new Date();

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForInteractive(page);
}

async function postIdByText(text: string): Promise<string> {
  return withDb(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT "id" FROM "PulsePost" WHERE "body" = $1`,
      [text],
    );
    if (!rows[0]) throw new Error(`post not found: ${text}`);
    return rows[0].id;
  });
}

async function postPoints(userId: string): Promise<number[]> {
  return withDb(async (client) => {
    const { rows } = await client.query<{ points: number }>(
      `SELECT "points" FROM "gamification_points"
       WHERE "userId" = $1 AND "activityKey" LIKE 'pulse.post:%' ORDER BY "createdAt"`,
      [userId],
    );
    return rows.map((row) => row.points);
  });
}

test.describe("CdM Pulse administration", () => {
  // Long journeys over a remote database: allow three minutes per test.
  test.describe.configure({ mode: "serial", timeout: 180_000 });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let ana: TestEmployee | null = null;
  let rui: TestEmployee | null = null;
  let anaPage: Page;
  let ruiPage: Page;
  let savedCaps: unknown = undefined;

  test.beforeAll(async ({ browser }, testInfo) => {
    if (testInfo.project.use.isMobile) return;
    savedCaps = await withDb(async (client) => {
      const { rows } = await client.query<{ value: unknown }>(
        `SELECT "value" FROM "Setting" WHERE "key" = $1`,
        [CAPS_KEY],
      );
      return rows[0] ? rows[0].value : null;
    });
    ana = await createTestEmployee(`${MARKER}ana`);
    rui = await createTestEmployee(`${MARKER}rui`);
    anaPage = await signInAs(browser, ana);
    ruiPage = await signInAs(browser, rui);
  });

  test.afterAll(async () => {
    const ids = [ana?.id, rui?.id].filter((value): value is string => Boolean(value));
    await withDb(async (client) => {
      // Put the daily caps back exactly as they were.
      if (savedCaps === null) {
        await client.query(`DELETE FROM "Setting" WHERE "key" = $1`, [CAPS_KEY]);
      } else if (savedCaps !== undefined) {
        await client.query(`UPDATE "Setting" SET "value" = $2 WHERE "key" = $1`, [
          CAPS_KEY,
          JSON.stringify(savedCaps),
        ]);
      }
      const posts = await client.query<{ id: string }>(
        `SELECT "id" FROM "PulsePost" WHERE "authorId" = ANY($1::text[])`,
        [ids],
      );
      const comments = await client.query<{ id: string }>(
        `SELECT "id" FROM "PulseComment" WHERE "authorId" = ANY($1::text[])`,
        [ids],
      );
      await client.query(
        `DELETE FROM "AuditLog" WHERE "entityId" = ANY($1::text[])
            OR ("action" IN ('pulse.analytics.export', 'play.activity.caps.update')
                AND "createdAt" >= ($2::timestamptz AT TIME ZONE 'UTC'))`,
        [
          [
            GROUP_ID,
            ...posts.rows.map((row) => row.id),
            ...comments.rows.map((row) => row.id),
          ],
          STARTED_AT,
        ],
      );
      // The "new report" notices this run sent to the real moderators.
      await client.query(
        `DELETE FROM "Notification" WHERE "type" = 'SYSTEM' AND "href" = '/admin/pulse'
           AND "createdAt" >= ($1::timestamptz AT TIME ZONE 'UTC')`,
        [STARTED_AT],
      );
    });
    await cleanupPulse(ids, [GROUP_ID]);
    await cleanup(`${MARKER}ana`, ana?.id ?? null, [], STARTED_AT);
    await cleanup(`${MARKER}rui`, rui?.id ?? null, [], STARTED_AT);
    await anaPage?.context().close();
    await ruiPage?.context().close();
  });

  test("an employee cannot open the Pulse administration or its export", async () => {
    const page = await ruiPage.goto("/admin/pulse");
    expect(page?.status()).toBe(403);
    const exported = await ruiPage.request.get("/admin/pulse/analytics/export");
    expect(exported.status()).toBe(403);
  });

  test("a reported post is hidden: it leaves the feed, the author is told and loses the points; restoring brings it back", async ({
    page,
  }) => {
    if (!ana) throw new Error("employee not created");
    await open(anaPage, "/pulse");
    await anaPage.getByRole("combobox", { name: "Nova publicação" }).fill(POST);
    await anaPage.getByRole("button", { name: "Publicar" }).click();
    await expect(anaPage.getByRole("article").filter({ hasText: POST })).toBeVisible();
    await expect.poll(() => postPoints(ana!.id)).toHaveLength(1);

    await open(ruiPage, "/pulse");
    const card = ruiPage.getByRole("article").filter({ hasText: POST });
    await card.getByRole("button", { name: "Opções da publicação" }).click();
    await card.getByRole("button", { name: "Denunciar" }).click();
    const dialog = ruiPage.getByRole("dialog", { name: "Denunciar conteúdo" });
    await dialog.getByLabel("Conteúdo ofensivo").check();
    await dialog.getByRole("button", { name: "Enviar denúncia" }).click();
    await expect(
      dialog.getByText("Obrigado. A equipa de moderação vai analisar."),
    ).toBeVisible();

    const moderatorsTold = await withDb(async (client) => {
      const { rows } = await client.query(
        `SELECT count(*)::int AS c FROM "Notification"
         WHERE "type" = 'SYSTEM' AND "href" = '/admin/pulse'
           AND "createdAt" >= ($1::timestamptz AT TIME ZONE 'UTC')`,
        [STARTED_AT],
      );
      return rows[0].c as number;
    });
    expect(moderatorsTold).toBeGreaterThan(0);

    await open(page, "/admin/pulse");
    const entry = page.getByRole("listitem").filter({ hasText: POST });
    await expect(entry.getByText("1 denúncia")).toBeVisible();
    await expect(entry.getByText("Conteúdo ofensivo")).toBeVisible();
    page.once("dialog", (confirm) => void confirm.accept());
    await entry.getByRole("button", { name: "Ocultar" }).click();
    const hiddenRow = page.getByRole("listitem").filter({ hasText: POST });
    await expect(hiddenRow.getByRole("button", { name: "Repor" })).toBeVisible();

    await open(ruiPage, "/pulse");
    await expect(ruiPage.getByRole("article").filter({ hasText: POST })).toHaveCount(0);
    const postId = await postIdByText(POST);
    const facts = await withDb(async (client) => {
      const report = await client.query<{ status: string }>(
        `SELECT "status" FROM "PulseReport" WHERE "postId" = $1`,
        [postId],
      );
      const told = await client.query(
        `SELECT count(*)::int AS c FROM "Notification" WHERE "userId" = $1 AND "type" = 'SYSTEM'`,
        [ana?.id],
      );
      return { reports: report.rows.map((row) => row.status), told: told.rows[0].c };
    });
    expect(facts).toEqual({ reports: ["RESOLVED"], told: 1 });
    const points = await postPoints(ana.id);
    expect(points).toHaveLength(2);
    expect(points[0] + points[1]).toBe(0);

    await hiddenRow.getByRole("button", { name: "Repor" }).click();
    await expect(page.getByText("Nenhum conteúdo ocultado.")).toBeVisible();
    await open(ruiPage, "/pulse");
    await expect(ruiPage.getByRole("article").filter({ hasText: POST })).toBeVisible();
  });

  test("unfounded reports on a comment are dismissed and the comment stays", async ({
    page,
  }) => {
    if (!ana || !rui) throw new Error("employees not created");
    const postId = await postIdByText(POST);
    const commentId = `c_${MARKER}`;
    await withDb(async (client) => {
      await client.query(
        `INSERT INTO "PulseComment" ("id", "postId", "authorId", "body", "updatedAt")
         VALUES ($1, $2, $3, $4, now())`,
        [commentId, postId, ana?.id, COMMENT],
      );
      await client.query(
        `INSERT INTO "PulseReport" ("id", "reporterId", "commentId", "reason")
         VALUES ($1, $2, $3, 'spam')`,
        [`r_${MARKER}`, rui?.id, commentId],
      );
    });

    await open(page, "/admin/pulse");
    const entry = page.getByRole("listitem").filter({ hasText: COMMENT });
    await expect(entry.getByText("Comentário", { exact: true })).toBeVisible();
    await entry.getByRole("button", { name: "Manter (sem infracção)" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: COMMENT })).toHaveCount(0);

    const state = await withDb(async (client) => {
      const report = await client.query<{ status: string }>(
        `SELECT "status" FROM "PulseReport" WHERE "commentId" = $1`,
        [commentId],
      );
      const comment = await client.query<{ hiddenAt: Date | null }>(
        `SELECT "hiddenAt" FROM "PulseComment" WHERE "id" = $1`,
        [commentId],
      );
      return { status: report.rows[0].status, hiddenAt: comment.rows[0].hiddenAt };
    });
    expect(state).toEqual({ status: "DISMISSED", hiddenAt: null });
  });

  test("an archived community is restored from the administration", async ({ page }) => {
    await withDb((client) =>
      client.query(
        `INSERT INTO "PulseGroup" ("id", "slug", "name", "visibility", "archivedAt", "updatedAt")
         VALUES ($1, $2, $3, 'PUBLIC', now(), now())`,
        [GROUP_ID, GROUP_ID.toLowerCase(), `Arquivo ${MARKER}`],
      ),
    );
    await open(page, "/admin/pulse/communities");
    const row = page.getByRole("listitem", { name: `Arquivo ${MARKER}` });
    await expect(row.getByText("Arquivada")).toBeVisible();
    await row.getByRole("button", { name: "Repor" }).click();
    await expect(row.getByRole("link", { name: "Gerir" })).toBeVisible();
    const archivedAt = await withDb(async (client) => {
      const { rows } = await client.query<{ archivedAt: Date | null }>(
        `SELECT "archivedAt" FROM "PulseGroup" WHERE "id" = $1`,
        [GROUP_ID],
      );
      return rows[0].archivedAt;
    });
    expect(archivedAt).toBeNull();
  });

  test("statistics count today's activity and export as CSV", async ({ page }) => {
    const today = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await open(page, `/admin/pulse/analytics?from=${today}&to=${today}`);
    await expect(page.getByText(`Período: ${today} a ${today} (1 dia)`)).toBeVisible();
    const posts = page
      .locator("dl > div")
      .filter({ has: page.getByText("Publicações", { exact: true }) });
    await expect(posts.locator("dd")).not.toHaveText("0");

    const csv = await page.request.get(
      `/admin/pulse/analytics/export?from=${today}&to=${today}`,
    );
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const body = await csv.text();
    expect(body).toContain('"Indicador";"Valor"');
    expect(body).toContain('"Publicações";');
  });

  test("a daily cap of 0 keeps the activity working but earns no points", async ({
    page,
  }) => {
    if (!ana) throw new Error("employee not created");
    await open(page, "/admin/pulse/points");
    await page.getByLabel("Publicar conteúdo relevante no CdM Pulse").fill("0");
    await page.getByRole("button", { name: "Guardar limites" }).click();
    await expect(page.getByText("Limites guardados.")).toBeVisible();

    const before = (await postPoints(ana.id)).length;
    await open(anaPage, "/pulse");
    await anaPage.getByRole("combobox", { name: "Nova publicação" }).fill(CAPPED_POST);
    await anaPage.getByRole("button", { name: "Publicar" }).click();
    await expect(
      anaPage.getByRole("article").filter({ hasText: CAPPED_POST }),
    ).toBeVisible();
    expect(await postPoints(ana.id)).toHaveLength(before);
  });
});
