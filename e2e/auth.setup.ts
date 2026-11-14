import { expect, test as setup } from "@playwright/test";
import { ADMIN_STORAGE_STATE } from "./helpers";

/** Signs in once as the seed administrator; other specs reuse the session. */
setup("authenticate as administrator", async ({ page }) => {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  setup.skip(!email || !password, "SEED_ADMIN_* not set");

  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email!);
  await page.getByLabel("Palavra-passe").fill(password!);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/");
  await page.context().storageState({ path: ADMIN_STORAGE_STATE });
});
