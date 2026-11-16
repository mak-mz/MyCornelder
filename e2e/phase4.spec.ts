import { type Browser, type Page } from "@playwright/test";
import { ADMIN_STORAGE_STATE, expect, passWelcome, test } from "./helpers";

/**
 * Phase 4 journeys: user administration and the temporary-password lifecycle,
 * global search, the audit log and the Content-Security-Policy header.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

const NEW_PASSWORD = "NovaSenha2026x";

async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Palavra-passe").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await passWelcome(page);
}

async function anonymousPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: "pt-PT",
  });
  return context.newPage();
}

test.describe("phase 4 administration", () => {
  // Creates accounts and audit entries, so it runs once, in order, on desktop.
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  const email = `e2e.${Date.now()}@cornelder.co.mz`;
  let temporaryPassword = "";

  test("admin creates a user and receives a temporary password", async ({ page }) => {
    await page.goto("/admin/users/new");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Nome próprio").fill("Teste");
    await page.getByLabel("Apelido").fill("Automático");
    await page.getByRole("checkbox", { name: /^Colaborador/ }).check();
    await page.getByRole("button", { name: "Criar utilizador" }).click();

    const alert = page
      .getByRole("status")
      .filter({ hasText: "Palavra-passe temporária" });
    await expect(alert).toBeVisible();
    temporaryPassword = (await alert.locator("code").textContent())?.trim() ?? "";
    expect(temporaryPassword).toHaveLength(14);
  });

  test("new user must change the temporary password before using the intranet", async ({
    browser,
  }) => {
    const page = await anonymousPage(browser);
    await signIn(page, email, temporaryPassword);
    await expect(page).toHaveURL(/\/change-password/);
    await expect(page.getByText("palavra-passe temporária")).toBeVisible();

    // Any other page sends them back until the password is changed.
    await page.goto("/news");
    await expect(page).toHaveURL(/\/change-password/);

    await page.getByLabel("Palavra-passe actual").fill(temporaryPassword);
    await page
      .getByRole("textbox", { name: "Nova palavra-passe", exact: true })
      .fill(NEW_PASSWORD);
    await page.getByLabel("Confirmar nova palavra-passe").fill(NEW_PASSWORD);
    await page.getByRole("button", { name: "Alterar palavra-passe" }).click();

    await expect(page).toHaveURL(/\/login\?passwordChanged=1/);
    await expect(page.getByText("Palavra-passe alterada.")).toBeVisible();

    await signIn(page, email, NEW_PASSWORD);
    await expect(page).toHaveURL("/");

    // An employee has no administration access.
    const response = await page.goto("/admin/users");
    expect(response?.status()).toBe(403);
    await page.context().close();
  });

  test("admin creates a department that appears in the list", async ({ page }) => {
    const name = `Departamento E2E ${Date.now()}`;
    await page.goto("/admin/departments/new");
    await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page).toHaveURL(/\/admin\/departments$/);
    await expect(page.getByRole("cell", { name })).toBeVisible();
  });

  test("audit log records the account creation and password change", async ({ page }) => {
    await page.goto("/admin/audit?category=user");
    await expect(page.getByRole("cell", { name: "user.create" }).first()).toBeVisible();

    await page.goto("/admin/audit?category=auth");
    await expect(
      page.getByRole("cell", { name: "auth.password.changed" }).first(),
    ).toBeVisible();
  });
});

test.describe("phase 4 search and hardening", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");

  test("top bar search finds news the user can read", async ({ page, isMobile }) => {
    await page.goto("/");
    if (isMobile) {
      // Phones get a search icon that opens the search page.
      await page.getByRole("link", { name: "Pesquisar", exact: true }).click();
      await expect(page).toHaveURL(/\/search$/);
    }
    const search = page.getByRole("searchbox").filter({ visible: true }).first();
    await search.fill("vacinação");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(page.getByRole("heading", { name: "Notícias" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Campanha de vacinação/ })).toBeVisible();
  });

  test("search explains short and empty queries", async ({ page }) => {
    await page.goto("/search?q=a");
    await expect(page.getByText("Escreva pelo menos 2 caracteres.")).toBeVisible();
    await page.goto("/search?q=zzxxqqww");
    await expect(page.getByText('Sem resultados para "zzxxqqww"')).toBeVisible();
  });

  test("pages are served with a nonce-based Content-Security-Policy", async ({
    page,
  }) => {
    const response = await page.goto("/");
    const policy = response?.headers()["content-security-policy"] ?? "";
    expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(policy).toContain("frame-ancestors 'none'");
  });
});
