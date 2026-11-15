import sharp from "sharp";
import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import { withDb } from "./play-db";

/**
 * Weekly on-call table: an administrator publishes it, the home page and the
 * sidebar highlight it, and /on-call shows it. Everything created here — the
 * table, its file and the notifications it sent — is removed again.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

const marker = `E2E piquete ${Date.now()}`;
const startedAt = new Date();

async function tableImage(): Promise<Buffer> {
  return sharp({
    create: { width: 1200, height: 500, channels: 3, background: "#ffffff" },
  })
    .png()
    .toBuffer();
}

test.describe("on-call table", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "publishing is a desktop task");

  test.afterAll(async () => {
    await withDb(async (client) => {
      const rows = await client.query<{ mediaId: string }>(
        `DELETE FROM "OnCallRoster" WHERE "notes" = $1 RETURNING "mediaId"`,
        [marker],
      );
      for (const { mediaId } of rows.rows) {
        await client.query(`DELETE FROM "MediaAsset" WHERE "id" = $1`, [mediaId]);
      }
      await client.query(
        // createdAt has no time zone (UTC); a JS Date would be sent in local time.
        `DELETE FROM "Notification"
         WHERE "href" = '/on-call' AND "createdAt" >= ($1::timestamptz AT TIME ZONE 'UTC')`,
        [startedAt.toISOString()],
      );
    });
  });

  test("a published table is highlighted on the home page and opens in full", async ({
    page,
  }) => {
    await page.goto("/admin/on-call");
    await waitForInteractive(page);
    await page.locator('input[type="file"]').setInputFiles({
      name: "piquete.png",
      mimeType: "image/png",
      buffer: await tableImage(),
    });
    await expect(page.getByText("Substituir")).toBeVisible();
    await page.getByLabel("Nota (opcional)").fill(marker);
    await page.getByRole("button", { name: "Publicar e notificar todos" }).click();
    await expect(page.getByText("Tabela de piquete guardada.")).toBeVisible();

    await page.goto("/");
    const banner = page.getByRole("region", { name: "Piquete", exact: true });
    await expect(banner.getByText("Novo")).toBeVisible();
    await banner.getByRole("link", { name: "Ver tabela" }).click();

    await expect(page).toHaveURL(/\/on-call$/);
    await expect(page.getByText(marker)).toBeVisible();
    await expect(page.getByRole("img", { name: /Tabela de piquete/ })).toBeVisible();
  });
});
