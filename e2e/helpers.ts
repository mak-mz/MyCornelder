import { type Page, expect } from "@playwright/test";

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
