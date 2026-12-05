import { type TestCards, cleanupCards, createTestCards } from "./cards-db";
import { ADMIN_STORAGE_STATE, expect, test } from "./helpers";
import { withDb } from "./play-db";

/**
 * CdM Cards, Phase 9: with scan counting on, opening a card from its QR code
 * or NFC tag is counted (card and source only); a plain visit is not. The
 * administrator sees the counts per source, template and department.
 */
const MARKER = `e2e${Date.now().toString(36)}`;

async function readSetting(): Promise<unknown> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT value FROM "Setting" WHERE key = 'cards.scanAnalytics'`,
    );
    return result.rows[0]?.value ?? null;
  });
}

async function writeSetting(value: boolean): Promise<void> {
  await withDb((client) =>
    client.query(
      `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('cards.scanAnalytics', $1, now())
       ON CONFLICT (key) DO UPDATE SET value = $1, "updatedAt" = now()`,
      [JSON.stringify(value)],
    ),
  );
}

async function scanSources(cardId: string): Promise<string[]> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT source::text FROM "CardScan" WHERE "cardId" = $1 ORDER BY source::text`,
      [cardId],
    );
    return result.rows.map((row: { source: string }) => row.source);
  });
}

test.describe("Card scan analytics", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.DATABASE_URL, "env not loaded");
  // The setting is put back afterwards, so only one project may change it.
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let cards: TestCards | null = null;
  let before: unknown = null;

  test.beforeAll(async () => {
    before = await readSetting();
    await writeSetting(true);
    cards = await createTestCards(MARKER);
  });

  test.afterAll(async () => {
    // Deleting the cards deletes their scans.
    if (cards) await cleanupCards(cards);
    if (typeof before === "boolean") await writeSetting(before);
    else
      await withDb((c) =>
        c.query(`DELETE FROM "Setting" WHERE key = 'cards.scanAnalytics'`),
      );
  });

  test.describe("a visitor", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("is counted when the card is opened from its QR code or NFC tag", async ({
      page,
    }) => {
      const slug = cards!.activeSlug;
      expect((await page.goto(`/c/${slug}?s=qr`))?.status()).toBe(200);
      expect((await page.goto(`/c/${slug}?s=nfc`))?.status()).toBe(200);
      expect((await page.goto(`/c/${slug}`))?.status()).toBe(200);
      expect((await page.goto(`/c/${slug}?s=bogus`))?.status()).toBe(200);
      // A link preview (the link pasted in a chat) is not a scan.
      const preview = await page.request.get(`/c/${slug}?s=link`, {
        headers: { "user-agent": "WhatsApp/2.23.20.0 A" },
      });
      expect(preview.status()).toBe(200);
      // Counted after the response is sent.
      await expect.poll(() => scanSources(cards!.userId)).toEqual(["NFC", "QR"]);
    });
  });

  test("the administrator sees the counts", async ({ browser }) => {
    const context = await browser.newContext({ storageState: ADMIN_STORAGE_STATE });
    const page = await context.newPage();
    await page.goto("/admin/cards/analytics");
    await expect(
      page.getByRole("heading", { name: "Estatísticas de leituras" }),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: "Código QR" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Por modelo" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Cornelder (padrão)" })).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "Sem departamento" }).first(),
    ).toBeVisible();
    await context.close();
  });
});
