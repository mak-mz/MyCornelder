import { type Page, test as base, expect } from "@playwright/test";

/** Shared constants for the e2e suite (not a test file). */
export const ADMIN_STORAGE_STATE = "playwright/.auth/admin.json";

/**
 * The top-bar clock renders only after React hydrates, so its presence means
 * buttons and menus now respond. In development, hydration can lag the first
 * paint by seconds; click client controls only after this.
 */
export async function waitForInteractive(page: Page): Promise<void> {
  await expect(page.locator("header time").first()).toBeAttached({ timeout: 30_000 });
}

/**
 * The suite's `test`: whenever a campaign pop-up (created by administrators,
 * possibly real ones) covers the page, it is closed before the next action, so
 * journeys never depend on which campaigns happen to be running.
 */
export const test = base.extend({
  page: async ({ page }, runTest) => {
    await page.addLocatorHandler(
      page.locator('[role="dialog"][aria-labelledby="campaign-title"]'),
      async (dialog) => {
        await dialog
          .getByRole("button", { name: /Fechar|Close/ })
          .first()
          .click();
      },
    );
    await runTest(page);
  },
});

/**
 * After a successful sign-in the welcome screen may show a value or the
 * mission and wait a few seconds so it can be read; "Continuar" skips that
 * pause. Without a statement there is no button and the intranet opens alone.
 */
export async function passWelcome(page: Page): Promise<void> {
  const welcome = page.getByRole("status").filter({ hasText: "A abrir a intranet" });
  await expect(welcome).toBeVisible();
  const proceed = welcome.getByRole("button", { name: "Continuar" });
  if (await proceed.isVisible()) await proceed.click();
}

export { expect };
