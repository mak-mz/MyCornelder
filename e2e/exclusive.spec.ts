import { expect, test } from "@playwright/test";
import { ADMIN_STORAGE_STATE, waitForInteractive } from "./helpers";

/**
 * Journeys that change what every signed-in person sees (an active campaign
 * pops up for everyone). They run in their own Playwright project, after the
 * desktop and mobile suites, so they never cover another test's page.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

test.describe("site-wide state", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");

  test("a campaign pops up once on the home page", async ({ page }) => {
    const title = `Campanha E2E ${Date.now()}`;
    await page.goto("/admin/campaigns");
    await page.getByRole("textbox", { name: "Título" }).fill(title);
    await page
      .getByRole("textbox", { name: "Texto", exact: true })
      .fill("Participe na semana da segurança.");
    await page.getByLabel("Frequência").selectOption("once");
    await page.getByRole("button", { name: "Criar campanha" }).click();
    await expect(page.getByText("Campanha guardada.")).toBeVisible();

    try {
      await page.goto("/");
      const popup = page.getByRole("dialog", { name: title });
      await expect(popup).toBeVisible();
      await popup.getByRole("button", { name: "Fechar" }).first().click();
      await expect(popup).toBeHidden();

      // "Once per person": a reload does not show it again.
      await page.reload();
      await waitForInteractive(page);
      await page.waitForTimeout(1500);
      await expect(page.getByRole("dialog", { name: title })).toHaveCount(0);
    } finally {
      await page.goto("/admin/campaigns");
      await page
        .getByRole("article")
        .filter({ hasText: title })
        .getByRole("button", { name: "Apagar" })
        .click();
      await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
    }
  });
});
