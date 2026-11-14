import { expect, test } from "@playwright/test";
import { ADMIN_STORAGE_STATE } from "./helpers";

/**
 * Phase 2 journeys: news, read confirmation, directory, departments, documents.
 * Runs against the seeded database with the administrator session created by
 * `auth.setup.ts`, so no test signs in on its own.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

test.describe("phase 2 modules", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");

  test("dashboard shows featured news", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Bem-vindo");
    await expect(page.getByText("Chegou o MyCornelder").first()).toBeVisible();
  });

  test("news list opens an article and confirms a mandatory read", async ({ page }) => {
    await page.goto("/news");
    await page
      .getByRole("link", { name: /Política de Segurança Portuária 2026/ })
      .click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Política de Segurança",
    );

    const confirm = page.getByRole("button", { name: "Confirmo a leitura" });
    if (await confirm.isVisible()) {
      await confirm.click();
    }
    await expect(page.getByText("Leitura confirmada")).toBeVisible();
  });

  test("directory search finds a colleague and opens the profile", async ({ page }) => {
    await page.goto("/directory");
    await page
      .getByRole("searchbox", { name: "Pesquisar colaboradores" })
      .fill("Mutemba");
    await page.getByRole("button", { name: "Pesquisar" }).click();
    await expect(page.getByText("1 colaborador")).toBeVisible();
    await page.getByRole("link", { name: "Pedro Mutemba" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pedro Mutemba");
    await expect(page.getByRole("link", { name: "Luísa Cossa" })).toBeVisible();
  });

  test("department page shows team, head and department news", async ({ page }) => {
    await page.goto("/departments/operacoes");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Operações Portuárias",
    );
    await expect(page.getByRole("heading", { name: /Equipa/ })).toBeVisible();
    await expect(page.getByText("Novo horário de operação").first()).toBeVisible();
  });

  test("documents centre lists folders and the upload entry point", async ({ page }) => {
    await page.goto("/documents");
    await expect(page.getByRole("navigation", { name: "Pastas" })).toContainText(
      "Políticas corporativas",
    );
    await expect(page.getByRole("link", { name: "Novo documento" })).toBeVisible();
  });

  test("editorial area lists seeded articles", async ({ page }) => {
    await page.goto("/news/manage");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Editorial");
    await expect(page.getByRole("link", { name: /Chegou o MyCornelder/ })).toBeVisible();
  });
});
