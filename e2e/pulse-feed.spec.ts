import { type Page, devices } from "@playwright/test";
import sharp from "sharp";
import { expect, test, waitForInteractive } from "./helpers";
import { type TestEmployee, cleanup, createTestEmployee, withDb } from "./play-db";
import { cleanupPulse, signInAs } from "./pulse-helpers";

/**
 * CdM Pulse — Phase 2 (social network): composer, photos, mentions,
 * comments and replies, reactions, reports, search, deletion, points, and the
 * server-side rules (private communities, media access, XSS). Two throw-away
 * employees do everything; every row they create is deleted afterwards.
 */

function letters(length: number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz";
  return Array.from({ length }, () => abc[Math.floor(Math.random() * abc.length)]).join(
    "",
  );
}

// Letters only: the @mention picker matches names made of letters.
const MARKER = `Pulse${letters(8)}`;
const STARTED_AT = new Date();

async function postIdByText(text: string): Promise<string> {
  return withDb(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT "id" FROM "PulsePost" WHERE "body" LIKE $1 ORDER BY "createdAt" DESC LIMIT 1`,
      [`%${text}%`],
    );
    if (!rows[0]) throw new Error(`post not found: ${text}`);
    return rows[0].id;
  });
}

/** Navigates and waits for hydration, so typing is not lost to React. */
async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForInteractive(page);
}

async function compose(page: Page, text: string): Promise<void> {
  await page.getByRole("combobox", { name: "Nova publicação" }).fill(text);
}

test.describe("CdM Pulse feed", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let ana: TestEmployee | null = null;
  let rui: TestEmployee | null = null;
  let anaPage: Page;
  let ruiPage: Page;
  const groupId = `e2e_${MARKER.toLowerCase()}`;
  const privateText = `Só para a equipa ${MARKER}`;

  test.beforeAll(async ({ browser }, testInfo) => {
    // Mobile projects skip these journeys; do not create users there.
    if (testInfo.project.use.isMobile) return;
    ana = await createTestEmployee(`${MARKER}ana`);
    rui = await createTestEmployee(`${MARKER}rui`);
    anaPage = await signInAs(browser, ana);
    ruiPage = await signInAs(browser, rui);
  });

  test.afterAll(async () => {
    const ids = [ana?.id, rui?.id].filter((id): id is string => Boolean(id));
    await cleanupPulse(ids, [groupId]);
    await cleanup(`${MARKER}ana`, ana?.id ?? null, [], STARTED_AT);
    await cleanup(`${MARKER}rui`, rui?.id ?? null, [], STARTED_AT);
    await anaPage?.context().close();
    await ruiPage?.context().close();
  });

  test("an employee posts with an @mention; the colleague is notified and points are awarded once", async () => {
    if (!ana || !rui) throw new Error("employees not created");
    await open(anaPage, "/pulse");
    const box = anaPage.getByRole("combobox", { name: "Nova publicação" });
    await box.fill(`Bom dia equipa, obrigado ${MARKER} pelo apoio de ontem `);
    await box.pressSequentially(`@${rui.displayName.slice(0, 14)}`);
    await anaPage.getByRole("option", { name: new RegExp(rui.displayName) }).click();
    await anaPage.getByRole("button", { name: "Publicar" }).click();

    const card = anaPage.getByRole("article").filter({ hasText: `obrigado ${MARKER}` });
    await expect(card).toBeVisible();
    await expect(card.getByRole("link", { name: `@${rui.displayName}` })).toHaveAttribute(
      "href",
      `/directory/${rui.id}`,
    );

    const postId = await postIdByText(`obrigado ${MARKER}`);
    // Notifications and points are written just after the response.
    const facts = () =>
      withDb(async (client) => {
        const n = await client.query(
          `SELECT count(*)::int AS c FROM "Notification" WHERE "userId" = $1 AND "type" = 'PULSE_MENTION'`,
          [rui?.id],
        );
        const p = await client.query(
          `SELECT "points" FROM "gamification_points" WHERE "activityKey" = $1`,
          [`pulse.post:${postId}`],
        );
        return {
          mention: n.rows[0].c as number,
          points: p.rows.map((r) => r.points as number),
        };
      });
    await expect.poll(facts).toEqual({ mention: 1, points: [10] });
  });

  test("a colleague comments, replies and reacts; the author is notified", async () => {
    if (!ana || !rui) throw new Error("employees not created");
    await open(ruiPage, "/pulse");
    const card = ruiPage.getByRole("article").filter({ hasText: `obrigado ${MARKER}` });
    await card
      .getByRole("combobox", { name: "Escrever um comentário" })
      .fill("De nada, foi um prazer!");
    await card.getByRole("button", { name: "Comentar" }).click();
    // The field empties only once the server has saved the comment.
    await expect(
      card.getByRole("combobox", { name: "Escrever um comentário" }),
    ).toHaveValue("");
    await expect(card.getByText("De nada, foi um prazer!")).toBeVisible();

    await card.getByRole("button", { name: "Responder" }).first().click();
    await card
      .getByRole("combobox", { name: "Escrever uma resposta" })
      .fill("E mais uma nota.");
    await card.getByRole("button", { name: "Responder" }).last().click();
    // The reply box closes only once the server has saved the reply.
    await expect(
      card.getByRole("combobox", { name: "Escrever uma resposta" }),
    ).toHaveCount(0);
    await expect(card.getByText("E mais uma nota.")).toBeVisible();

    const celebrate = card.getByRole("button", { name: /Parabéns/ });
    await celebrate.click();
    await expect(celebrate).toHaveAttribute("aria-pressed", "true");
    await expect(celebrate).toContainText("1");

    const rows = await withDb(async (client) => {
      const c = await client.query(
        `SELECT "parentId" FROM "PulseComment" c JOIN "PulsePost" p ON p."id" = c."postId"
         WHERE p."authorId" = $1 ORDER BY c."createdAt"`,
        [ana?.id],
      );
      const n = await client.query(
        `SELECT "type" FROM "Notification" WHERE "userId" = $1 AND "type" IN ('PULSE_COMMENT','PULSE_REACTION')`,
        [ana?.id],
      );
      return { comments: c.rows, types: n.rows.map((r) => r.type as string) };
    });
    expect(rows.comments).toHaveLength(2);
    expect(rows.comments[0].parentId).toBeNull();
    expect(rows.comments[1].parentId).not.toBeNull();
    // Reaction notifications are opt-in, so only comments notified the author.
    expect(rows.types.filter((type) => type === "PULSE_REACTION")).toHaveLength(0);
    expect(rows.types.filter((type) => type === "PULSE_COMMENT").length).toBeGreaterThan(
      0,
    );

    // Choosing the same reaction again removes it.
    await celebrate.click();
    await expect(celebrate).toHaveAttribute("aria-pressed", "false");
  });

  test("user text is shown as text, never as HTML", async () => {
    await open(anaPage, "/pulse");
    const payload = `<img src=x onerror="window.__pulseXss=1"> ${MARKER} xss`;
    await compose(anaPage, payload);
    await anaPage.getByRole("button", { name: "Publicar" }).click();
    const card = anaPage.getByRole("article").filter({ hasText: `${MARKER} xss` });
    await expect(card).toContainText("<img src=x");
    expect(await anaPage.evaluate(() => "__pulseXss" in window)).toBe(false);
  });

  test("a photo is uploaded as WebP and shown in the post", async () => {
    await open(anaPage, "/pulse");
    const photo = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: "#2E2E6F" },
    })
      .jpeg()
      .toBuffer();
    await compose(anaPage, `Fotografia do terminal ${MARKER}`);
    await anaPage
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "terminal.jpg", mimeType: "image/jpeg", buffer: photo });
    await expect(anaPage.getByRole("button", { name: "Remover" })).toBeVisible();
    await anaPage.getByRole("button", { name: "Publicar" }).click();

    const card = anaPage
      .getByRole("article")
      .filter({ hasText: `Fotografia do terminal ${MARKER}` });
    const image = card.locator('img[src^="/api/media/"]');
    await expect(image).toBeVisible();
    const response = await anaPage.request.get((await image.getAttribute("src")) ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/webp");

    // The photo opens in a viewer on the same page (no new tab, same URL);
    // "Fechar" returns to the feed at the same scroll position.
    const feedUrl = anaPage.url();
    const tabsBefore = anaPage.context().pages().length;
    const photoButton = card.getByRole("button", { name: "Ver foto 1 de 1" });
    await photoButton.scrollIntoViewIfNeeded();
    const scrollBefore = await anaPage.evaluate(() => window.scrollY);
    await photoButton.click();
    const viewer = anaPage.getByRole("dialog", { name: "Visualizador de fotos" });
    await expect(viewer).toBeVisible();
    await expect(viewer.locator('img[src^="/api/media/"]')).toBeVisible();
    expect(anaPage.url()).toBe(feedUrl);
    expect(anaPage.context().pages().length).toBe(tabsBefore);
    await test.info().attach("photo-viewer", {
      body: await anaPage.screenshot({ path: "test-results/pulse-photo-viewer.png" }),
      contentType: "image/png",
    });
    await viewer.getByRole("button", { name: "Fechar" }).click();
    await expect(viewer).toBeHidden();
    expect(await anaPage.evaluate(() => window.scrollY)).toBe(scrollBefore);
    // Escape closes it too.
    await card.getByRole("button", { name: "Ver foto 1 de 1" }).click();
    await expect(viewer).toBeVisible();
    await anaPage.keyboard.press("Escape");
    await expect(viewer).toBeHidden();

    // Visual record of a real post card, on desktop and on a real phone
    // profile (a resized desktop page keeps the desktop sidebar).
    await test.info().attach("post-card-desktop", {
      body: await card.screenshot({ path: "test-results/pulse-card-desktop.png" }),
      contentType: "image/png",
    });
    const phone = await anaPage
      .context()
      .browser()
      ?.newContext({
        ...devices["Pixel 7"],
        storageState: await anaPage.context().storageState(),
        locale: "pt-PT",
        timezoneId: "Africa/Maputo",
      });
    if (!phone) throw new Error("no browser");
    const mobile = await phone.newPage();
    await open(mobile, "/pulse");
    await expect(
      mobile.getByRole("article").filter({ hasText: `Fotografia do terminal ${MARKER}` }),
    ).toBeVisible();
    await test.info().attach("feed-mobile", {
      body: await mobile.screenshot({ path: "test-results/pulse-feed-mobile.png" }),
      contentType: "image/png",
    });
    const overflow = await mobile.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await phone.close();
  });

  test("a private community's posts and photos stay inside the community", async () => {
    if (!ana || !rui) throw new Error("employees not created");
    await withDb(async (client) => {
      await client.query(
        `INSERT INTO "PulseGroup" ("id", "slug", "name", "visibility", "updatedAt")
         VALUES ($1, $1, $2, 'PRIVATE', CURRENT_TIMESTAMP)`,
        [groupId, `Equipa privada ${MARKER}`],
      );
      await client.query(
        `INSERT INTO "PulseGroupMember" ("groupId", "userId", "role", "status", "joinedAt")
         VALUES ($1, $2, 'ADMIN', 'ACTIVE', CURRENT_TIMESTAMP)`,
        [groupId, ana?.id],
      );
    });
    await open(anaPage, "/pulse");
    await compose(anaPage, privateText);
    await anaPage
      .getByLabel("Publicar em")
      .selectOption({ label: `Equipa privada ${MARKER}` });
    const photo = await sharp({
      create: { width: 400, height: 300, channels: 3, background: "#FF9012" },
    })
      .png()
      .toBuffer();
    await anaPage
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "privada.png", mimeType: "image/png", buffer: photo });
    await expect(anaPage.getByRole("button", { name: "Remover" })).toBeVisible();
    await anaPage.getByRole("button", { name: "Publicar" }).click();
    const card = anaPage.getByRole("article").filter({ hasText: privateText });
    await expect(card).toBeVisible();
    const imageSrc =
      (await card.locator('img[src^="/api/media/"]').getAttribute("src")) ?? "";
    const postId = await postIdByText(privateText);

    // Not a member: not in the feed, the post is a 404, the photo is a 404.
    await open(ruiPage, "/pulse");
    await expect(ruiPage.getByRole("article").first()).toBeVisible();
    await expect(ruiPage.getByText(privateText)).toHaveCount(0);
    const direct = await ruiPage.goto(`/pulse/posts/${postId}`);
    expect(direct?.status()).toBe(404);
    expect((await ruiPage.request.get(imageSrc)).status()).toBe(404);
    // Searching does not reveal it either.
    // (The page repeats the query itself, so look for a result link.)
    await open(ruiPage, `/search?q=${encodeURIComponent(privateText)}`);
    await expect(ruiPage.getByText(/Sem resultados/)).toBeVisible();
    await expect(ruiPage.locator(`a[href="/pulse/posts/${postId}"]`)).toHaveCount(0);

    // Once a member, everything opens.
    await withDb((client) =>
      client.query(
        `INSERT INTO "PulseGroupMember" ("groupId", "userId", "status", "joinedAt")
         VALUES ($1, $2, 'ACTIVE', CURRENT_TIMESTAMP)`,
        [groupId, rui?.id],
      ),
    );
    await open(ruiPage, "/pulse");
    await expect(ruiPage.getByText(privateText)).toBeVisible();
    expect((await ruiPage.request.get(imageSrc)).status()).toBe(200);
  });

  test("a colleague reports a post once; the global search finds posts", async () => {
    await open(ruiPage, "/pulse");
    const card = ruiPage.getByRole("article").filter({ hasText: `obrigado ${MARKER}` });
    const report = async () => {
      await card.getByRole("button", { name: "Opções da publicação" }).click();
      await card.getByRole("button", { name: "Denunciar" }).click();
      const dialog = ruiPage.getByRole("dialog", { name: "Denunciar conteúdo" });
      await dialog.getByLabel("Informação falsa").check();
      await dialog.getByRole("button", { name: "Enviar denúncia" }).click();
      return dialog;
    };
    const first = await report();
    await expect(
      first.getByText("Obrigado. A equipa de moderação vai analisar."),
    ).toBeVisible();
    await first.getByRole("button", { name: "Fechar" }).click();
    await ruiPage.reload();
    await waitForInteractive(ruiPage);
    const second = await report();
    await expect(second.getByText("Já denunciou este conteúdo.")).toBeVisible();

    await ruiPage.goto(`/search?q=${encodeURIComponent(`obrigado ${MARKER}`)}`);
    await expect(ruiPage.getByRole("heading", { name: "CdM Pulse" })).toBeVisible();
    await expect(
      ruiPage.getByRole("link", { name: new RegExp(`obrigado ${MARKER}`) }),
    ).toBeVisible();
  });

  test("the author deletes a post and its points are taken back", async () => {
    await open(anaPage, "/pulse");
    const card = anaPage.getByRole("article").filter({ hasText: `obrigado ${MARKER}` });
    const postId = await postIdByText(`obrigado ${MARKER}`);
    anaPage.once("dialog", (dialog) => void dialog.accept());
    await card.getByRole("button", { name: "Opções da publicação" }).click();
    await card.getByRole("button", { name: "Eliminar" }).click();
    await expect(
      anaPage.getByRole("article").filter({ hasText: `obrigado ${MARKER}` }),
    ).toHaveCount(0);

    const ledger = await withDb(async (client) => {
      const { rows } = await client.query(
        `SELECT "points", "source" FROM "gamification_points"
         WHERE "activityKey" IN ($1, $2) ORDER BY "createdAt"`,
        [`pulse.post:${postId}`, `pulse.post:${postId}:reversed`],
      );
      return rows.map((row) => [row.points as number, row.source as string]);
    });
    expect(ledger).toEqual([
      [10, "ACTIVITY"],
      [-10, "ADJUSTMENT"],
    ]);
  });
});
