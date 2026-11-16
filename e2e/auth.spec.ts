import { expect, passWelcome, test, waitForInteractive } from "./helpers";

/**
 * Critical journey: sign-in.
 * The seeded credentials come from the environment so nothing is hard-coded.
 */
const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;

test.describe("authentication", () => {
  test("anonymous visitors are redirected to the login page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
    await expect(
      page.getByRole("heading", { name: "Entrar no MyCornelder" }),
    ).toBeVisible();
  });

  test("login page is accessible: labelled fields and a submit button", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByLabel("E-mail")).toBeVisible();
    await expect(page.getByLabel("Palavra-passe")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });

  test("wrong credentials show a generic error", async ({ page }) => {
    test.skip(!adminEmail, "SEED_ADMIN_EMAIL not set");
    await page.goto("/login");
    // A non-existent account: never trips the real admin's lockout counter.
    await page.getByLabel("E-mail").fill("nobody@cornelder.co.mz");
    await page.getByLabel("Palavra-passe").fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Entrar" }).click();
    // Next.js adds an empty route announcer with role="alert"; match ours by text.
    await expect(
      page.getByRole("alert").filter({ hasText: "incorrectos" }),
    ).toBeVisible();
  });

  test("administrator signs in, sees the dashboard and the admin link, then signs out", async ({
    page,
  }) => {
    test.skip(!adminEmail || !adminPassword, "SEED_ADMIN_* not set");
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail!);
    await page.getByLabel("Palavra-passe").fill(adminPassword!);
    await page.getByRole("button", { name: "Entrar" }).click();
    // The welcome screen holds /login for a moment before moving on.
    await passWelcome(page);

    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Bem-vindo");
    await waitForInteractive(page);

    // On small screens the navigation is inside the drawer.
    const openMenu = page.getByRole("button", { name: "Abrir menu" });
    const isMobile = await openMenu.isVisible();
    if (isMobile) await openMenu.click();
    await expect(
      page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", {
        name: "Administração",
      }),
    ).toBeVisible();
    if (isMobile) {
      await page.getByRole("button", { name: "Fechar menu" }).click();
    }

    await page.getByRole("button", { name: "Menu da conta" }).click();
    await page.getByRole("menuitem", { name: "Terminar sessão" }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
