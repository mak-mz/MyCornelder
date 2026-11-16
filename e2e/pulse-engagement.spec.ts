import type { Page } from "@playwright/test";
import sharp from "sharp";
import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import { type TestEmployee, cleanup, createTestEmployee, withDb } from "./play-db";
import { cleanupPulse, signInAs } from "./pulse-helpers";

/**
 * CdM Pulse — Phase 4 (engagement): recognition through moderation into the
 * feed with points for the recipient and an HR highlight; named and anonymous
 * ideas with review; confirmed event attendance (points, and their reversal)
 * and the event gallery; notification settings and the polling bell.
 * Two throw-away employees take part; the administrator moderates, reviews
 * and organises a draft event nobody else sees. Everything is deleted after.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

function letters(length: number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz";
  return Array.from({ length }, () => abc[Math.floor(Math.random() * abc.length)]).join(
    "",
  );
}

const MARKER = `Eng${letters(8)}`;
const RECOGNITION = `Obrigado pela ajuda ${MARKER}`;
const IDEA = `Ideia ${MARKER} sinalização`;
const ANONYMOUS_IDEA = `Ideia anónima ${MARKER}`;
const EVENT_ID = `e2e_${MARKER}`;
const STARTED_AT = new Date();

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForInteractive(page);
}

async function activityEntries(userId: string, rule: string) {
  return withDb(async (client) => {
    const { rows } = await client.query<{ points: number; activityKey: string }>(
      `SELECT "points", "activityKey" FROM "gamification_points"
       WHERE "userId" = $1 AND "activityKey" LIKE $2 ORDER BY "createdAt"`,
      [userId, `${rule}:%`],
    );
    return rows;
  });
}

async function ideaRow(title: string) {
  return withDb(async (client) => {
    const { rows } = await client.query<{
      id: string;
      authorId: string | null;
      isAnonymous: boolean;
    }>(`SELECT "id", "authorId", "isAnonymous" FROM "PulseIdea" WHERE "title" = $1`, [
      title,
    ]);
    return rows[0] ?? null;
  });
}

test.describe("CdM Pulse engagement", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let ana: TestEmployee | null = null;
  let rui: TestEmployee | null = null;
  let anaPage: Page;
  let ruiPage: Page;

  test.beforeAll(async ({ browser }, testInfo) => {
    if (testInfo.project.use.isMobile) return;
    ana = await createTestEmployee(`${MARKER}ana`);
    rui = await createTestEmployee(`${MARKER}rui`);
    anaPage = await signInAs(browser, ana);
    ruiPage = await signInAs(browser, rui);
  });

  test.afterAll(async () => {
    const ids = [ana?.id, rui?.id].filter((value): value is string => Boolean(value));
    await withDb(async (client) => {
      const like = `%${MARKER}%`;
      const recognitions = await client.query<{ id: string }>(
        `DELETE FROM "RecognitionPost" WHERE "title" LIKE $1 RETURNING "id"`,
        [like],
      );
      const ideas = await client.query<{ id: string }>(
        `DELETE FROM "PulseIdea" WHERE "title" LIKE $1 RETURNING "id"`,
        [like],
      );
      const gallery = await client.query<{ assetId: string }>(
        `SELECT "assetId" FROM "EventAttachment" WHERE "eventId" = $1`,
        [EVENT_ID],
      );
      await client.query(`DELETE FROM "Event" WHERE "id" = $1`, [EVENT_ID]);
      await client.query(`DELETE FROM "MediaAsset" WHERE "id" = ANY($1::text[])`, [
        gallery.rows.map((row) => row.assetId),
      ]);
      await client.query(`DELETE FROM "AuditLog" WHERE "entityId" = ANY($1::text[])`, [
        [
          EVENT_ID,
          ...recognitions.rows.map((row) => row.id),
          ...ideas.rows.map((row) => row.id),
        ],
      ]);
      await client.query(
        `DELETE FROM "Notification" WHERE "title" LIKE $1 OR "body" LIKE $1`,
        [like],
      );
    });
    await cleanupPulse(ids, []);
    await cleanup(`${MARKER}ana`, ana?.id ?? null, [], STARTED_AT);
    await cleanup(`${MARKER}rui`, rui?.id ?? null, [], STARTED_AT);
    await anaPage?.context().close();
    await ruiPage?.context().close();
  });

  test("a recognition is moderated, reaches the feed, pays the recipient and can be highlighted", async ({
    page,
  }) => {
    if (!ana) throw new Error("employee not created");
    await open(ruiPage, "/recognition");
    await ruiPage.getByLabel("Para").selectOption({ label: ana.displayName });
    await ruiPage.getByLabel("Categoria").selectOption({ label: "Trabalho em equipa" });
    await ruiPage.getByLabel("Mensagem curta").fill(RECOGNITION);
    await ruiPage.getByRole("button", { name: "Publicar reconhecimento" }).click();
    await expect(ruiPage.getByText("Enviado para moderação.")).toBeVisible();

    await open(page, "/recognition/moderate");
    const pending = page.getByRole("article").filter({ hasText: RECOGNITION });
    await pending.getByRole("button", { name: "Aprovar" }).click();
    await expect(pending).toHaveCount(0);

    await open(anaPage, "/pulse");
    const card = anaPage.getByRole("article").filter({ hasText: RECOGNITION });
    await expect(card).toBeVisible();
    await expect(card.getByText("Trabalho em equipa")).toBeVisible();
    await expect(card.getByRole("link", { name: ana.displayName })).toBeVisible();

    // The feed card and the points are written just after the response.
    await expect
      .poll(async () =>
        (await activityEntries(ana!.id, "pulse.recognition_received")).map(
          (row) => row.points > 0,
        ),
      )
      .toEqual([true]);

    await open(page, "/recognition");
    const wallCard = page.getByRole("article").filter({ hasText: RECOGNITION });
    await wallCard.getByRole("button", { name: "Destacar" }).click();
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: RECOGNITION })
        .getByText("Em destaque", { exact: true }),
    ).toBeVisible();
  });

  test("a named idea earns points, stays private until approved and notifies its author", async ({
    page,
  }) => {
    if (!ana) throw new Error("employee not created");
    await open(anaPage, "/pulse/ideas/new");
    await anaPage.getByLabel("Título").fill(IDEA);
    await anaPage.getByLabel("Área").selectOption({ label: "Segurança" });
    await anaPage
      .getByLabel("Descrição")
      .fill("Colocar sinalização nova na zona de parqueamento dos camiões.");
    await anaPage.getByRole("button", { name: "Submeter ideia" }).click();
    await expect(
      anaPage.getByText(/Ideia submetida com a referência ID-\d{4}-\d{5}/),
    ).toBeVisible();

    const idea = await ideaRow(IDEA);
    expect(idea?.authorId).toBe(ana.id);
    expect(await activityEntries(ana.id, "pulse.idea")).toHaveLength(1);

    const hidden = await ruiPage.goto(`/pulse/ideas/${idea?.id}`);
    expect(hidden?.status()).toBe(404);

    await open(page, `/pulse/ideas/${idea?.id}`);
    await page.getByLabel("Estado").selectOption("APPROVED");
    await page
      .getByLabel("Resposta (visível a quem pode ver a ideia)")
      .fill("Boa proposta, vamos avançar.");
    await page.getByRole("button", { name: "Guardar revisão" }).click();
    await expect(page.getByText("Revisão guardada.")).toBeVisible();

    const notified = await withDb(async (client) => {
      const { rows } = await client.query(
        `SELECT count(*)::int AS c FROM "Notification" WHERE "userId" = $1 AND "type" = 'IDEA_STATUS'`,
        [ana?.id],
      );
      return rows[0].c as number;
    });
    expect(notified).toBe(1);

    await open(ruiPage, "/pulse/ideas");
    await expect(ruiPage.getByText(IDEA)).toBeVisible();
  });

  test("an anonymous idea stores no author, earns nothing and is not listed as the author's", async () => {
    if (!ana) throw new Error("employee not created");
    await open(anaPage, "/pulse/ideas/new");
    await anaPage.getByLabel("Título").fill(ANONYMOUS_IDEA);
    await anaPage
      .getByLabel("Descrição")
      .fill("Uma sugestão enviada sem identificação, para testar o anonimato.");
    await anaPage.getByLabel("Submeter de forma anónima").check();
    await expect(anaPage.getByText("Adicionar fotografia ou PDF")).toHaveCount(0);
    await anaPage.getByRole("button", { name: "Submeter ideia" }).click();
    await expect(anaPage.getByText(/Ideia submetida com a referência/)).toBeVisible();

    const idea = await ideaRow(ANONYMOUS_IDEA);
    expect(idea).toMatchObject({ authorId: null, isAnonymous: true });
    const audit = await withDb(async (client) => {
      const { rows } = await client.query<{ actorId: string | null }>(
        `SELECT "actorId" FROM "AuditLog" WHERE "entityId" = $1`,
        [idea?.id],
      );
      return rows;
    });
    expect(audit).toEqual([{ actorId: null }]);
    expect(await activityEntries(ana.id, "pulse.idea")).toHaveLength(1);

    await open(anaPage, "/pulse/ideas?view=mine");
    await expect(anaPage.getByText(IDEA)).toBeVisible();
    await expect(anaPage.getByText(ANONYMOUS_IDEA)).toHaveCount(0);
  });

  test("confirmed attendance pays points, withdrawing it takes them back, and photos go to the gallery", async ({
    page,
  }) => {
    if (!ana) throw new Error("employee not created");
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await withDb(async (client) => {
      const admin = await client.query<{ id: string }>(
        `SELECT "id" FROM "User" WHERE "email" = $1`,
        [process.env.SEED_ADMIN_EMAIL],
      );
      await client.query(
        `INSERT INTO "Event" ("id", "slug", "title", "description", "startsAt", "endsAt",
           "organiserId", "status", "rsvpEnabled", "updatedAt")
         VALUES ($1, $2, $3, 'Evento de teste automático.', $4, $5, $6, 'DRAFT', true, now())`,
        [
          EVENT_ID,
          EVENT_ID.toLowerCase(),
          `Evento ${MARKER}`,
          yesterday,
          new Date(yesterday.getTime() + 60 * 60 * 1000),
          admin.rows[0].id,
        ],
      );
      await client.query(
        `INSERT INTO "EventRsvp" ("eventId", "userId", "status", "updatedAt")
         VALUES ($1, $2, 'GOING', now())`,
        [EVENT_ID, ana?.id],
      );
    });

    await open(page, `/events/manage/${EVENT_ID}`);
    const attendance = page.getByRole("list", { name: "Confirmar presenças" });
    const box = attendance.getByLabel(ana.displayName);
    await box.check();
    await expect
      .poll(() => activityEntries(ana!.id, "pulse.event_attended"))
      .toHaveLength(1);
    await box.uncheck();
    await expect
      .poll(async () =>
        (await activityEntries(ana!.id, "pulse.event_attended")).map((row) => row.points),
      )
      .toEqual([expect.any(Number), expect.any(Number)]);
    const [award, reversal] = await activityEntries(ana.id, "pulse.event_attended");
    expect(award.points + reversal.points).toBe(0);
    expect(reversal.activityKey.endsWith(":reversed")).toBe(true);

    const photo = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#2E2E6F" },
    })
      .png()
      .toBuffer();
    await page
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "evento.png", mimeType: "image/png", buffer: photo });
    await expect(page.getByText("1 de 30 fotografias")).toBeVisible();
    const stored = await withDb(async (client) => {
      const { rows } = await client.query<{ mimeType: string }>(
        `SELECT m."mimeType" FROM "EventAttachment" a JOIN "MediaAsset" m ON m."id" = a."assetId"
         WHERE a."eventId" = $1 AND a."isGallery" = true`,
        [EVENT_ID],
      );
      return rows;
    });
    expect(stored).toEqual([{ mimeType: "image/webp" }]);
  });

  test("an employee turns reaction notifications on, and the bell refreshes by itself", async () => {
    if (!ana) throw new Error("employee not created");
    await open(anaPage, "/notifications/settings");
    const reactions = anaPage.getByLabel(/^Reacções/);
    await expect(reactions).not.toBeChecked();
    await reactions.check();
    await anaPage.getByRole("button", { name: "Guardar preferências" }).click();
    await expect(anaPage.getByText("Preferências guardadas.")).toBeVisible();
    await expect(anaPage.getByLabel(/^Reacções/)).toBeChecked();

    await withDb(async (client) => {
      await client.query(
        `UPDATE "Notification" SET "readAt" = now() WHERE "userId" = $1 AND "readAt" IS NULL`,
        [ana?.id],
      );
    });
    await open(anaPage, "/pulse");
    await withDb(async (client) => {
      await client.query(
        `INSERT INTO "Notification" ("id", "userId", "type", "title")
         VALUES ($1, $2, 'SYSTEM', $3)`,
        [`n_${MARKER}`, ana?.id, `Aviso ${MARKER}`],
      );
    });
    // The bell checks every minute; coming back to the tab checks at once.
    await anaPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(
      anaPage.getByRole("link", { name: "1 notificação por ler" }),
    ).toBeVisible();
  });
});
