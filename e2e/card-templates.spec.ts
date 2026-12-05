import { removeCardHolder } from "./cards-db";
import { ADMIN_STORAGE_STATE, expect, signInAs, test } from "./helpers";
import { type TestEmployee, createTestEmployee, withDb } from "./play-db";

/**
 * CdM Cards, Phase 5b: an administrator creates a card template, edits it in
 * the designer (with the contrast check and the version lock), archives and
 * restores it. Employees cannot open the designer.
 */
const MARKER = `e2e${Date.now().toString(36)}`;
const TEMPLATE_NAME = `Modelo ${MARKER}`;

interface TemplateRow {
  version: number;
  archivedAt: Date | null;
  brand: { textColor: string };
}

async function findTemplate(id: string): Promise<TemplateRow | null> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT "version", "archivedAt", "brand" FROM "CardTemplate" WHERE "id" = $1`,
      [id],
    );
    return (result.rows[0] as TemplateRow | undefined) ?? null;
  });
}

async function templateAuditActions(id: string): Promise<string[]> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT "action" FROM "AuditLog" WHERE "entityId" = $1 ORDER BY "createdAt"`,
      [id],
    );
    return result.rows.map((row: { action: string }) => row.action);
  });
}

async function defaultTemplate(): Promise<{ ids: string[]; version: number }> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT "id", "version" FROM "CardTemplate" WHERE "isDefault" ORDER BY "id"`,
    );
    const rows = result.rows as { id: string; version: number }[];
    return { ids: rows.map((row) => row.id), version: rows[0]?.version ?? 0 };
  });
}

/** Gives the default role back to the template that had it before the run. */
async function restoreDefault(id: string): Promise<void> {
  await withDb((client) =>
    client.query(
      `UPDATE "CardTemplate" SET "isDefault" = ("id" = $1) WHERE "isDefault" OR "id" = $1`,
      [id],
    ),
  );
}

async function removeTemplate(id: string): Promise<void> {
  await withDb(async (client) => {
    await client.query(`DELETE FROM "AuditLog" WHERE "entityId" = $1`, [id]);
    await client.query(`DELETE FROM "CardTemplate" WHERE "id" = $1`, [id]);
  });
}

test.describe("Card templates", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");
  test.use({ storageState: ADMIN_STORAGE_STATE });

  let employee: TestEmployee | null = null;
  let templateId = "";
  let previousDefault = { ids: [] as string[], version: 0 };

  test.beforeAll(async () => {
    employee = await createTestEmployee(MARKER);
    previousDefault = await defaultTemplate();
  });

  test.afterAll(async () => {
    if (previousDefault.ids[0]) await restoreDefault(previousDefault.ids[0]);
    if (templateId) await removeTemplate(templateId);
    if (employee) await removeCardHolder(employee.id);
  });

  test("a new template is created from the Cornelder design", async ({ page }) => {
    await page.goto("/admin/cards");
    await page.getByRole("link", { name: /Modelos de cartão/ }).click();
    await expect(page).toHaveURL("/admin/cards/templates");

    await page.getByLabel("Nome do modelo").fill(TEMPLATE_NAME);
    await page.getByRole("button", { name: "Criar modelo" }).click();
    await expect(page).toHaveURL(/\/admin\/cards\/templates\/c[a-z0-9]+$/);
    templateId = page.url().split("/").pop()!;
    await expect(
      page.getByRole("heading", { name: `Modelo: ${TEMPLATE_NAME}` }),
    ).toBeVisible();
    expect((await findTemplate(templateId))?.version).toBe(1);
  });

  test("a low-contrast text colour blocks saving; a readable one saves", async ({
    page,
  }) => {
    await page.goto(`/admin/cards/templates/${templateId}`);
    await page.getByRole("button", { name: "Marca" }).click();
    const text = page.locator("#brand-textColor");
    const background = await page.locator("#brand-backgroundColor").inputValue();

    await text.fill(background);
    await expect(page.getByText("Contraste insuficiente com o fundo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar modelo" })).toBeDisabled();

    await text.fill("#1A1A1A");
    await page.getByRole("button", { name: "Guardar modelo" }).click();
    await expect(page.getByText("Modelo guardado.")).toBeVisible();
    const saved = await findTemplate(templateId);
    expect(saved).toMatchObject({ version: 2, brand: { textColor: "#1A1A1A" } });
  });

  test("a save over someone else's newer version is refused", async ({ page }) => {
    await page.goto(`/admin/cards/templates/${templateId}`);
    await withDb((client) =>
      client.query(
        `UPDATE "CardTemplate" SET "version" = "version" + 1 WHERE "id" = $1`,
        [templateId],
      ),
    );
    await page.getByLabel("Nome do modelo").fill(`${TEMPLATE_NAME} B`);
    await page.getByRole("button", { name: "Guardar modelo" }).click();
    await expect(page.getByText(/Outra pessoa guardou este modelo/)).toBeVisible();
    expect((await findTemplate(templateId))?.version).toBe(3);

    // Reloading brings in the saved version, so the next save goes through.
    await page.getByRole("button", { name: "Recarregar o modelo guardado" }).click();
    await expect(page.getByText(/Outra pessoa guardou este modelo/)).toHaveCount(0);
    await expect(page.getByLabel("Nome do modelo")).toHaveValue(TEMPLATE_NAME);
  });

  test("a template can be archived and restored", async ({ page }) => {
    await page.goto(`/admin/cards/templates/${templateId}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Arquivar modelo" }).click();
    await expect(page.getByText("Modelo arquivado.")).toBeVisible();
    await expect(page.getByText(/Este modelo está arquivado/)).toBeVisible();
    expect((await findTemplate(templateId))?.archivedAt).not.toBeNull();

    await page.getByRole("button", { name: "Repor modelo" }).click();
    await expect(page.getByText("Modelo reposto.")).toBeVisible();
    expect((await findTemplate(templateId))?.archivedAt).toBeNull();
  });

  test("making it the default takes the role from the previous default", async ({
    page,
  }) => {
    await page.goto(`/admin/cards/templates/${templateId}`);
    await page.getByLabel("Modelo padrão").check();
    await page.getByRole("button", { name: "Guardar modelo" }).click();
    await expect(page.getByText("Modelo guardado.")).toBeVisible();

    const now = await defaultTemplate();
    expect(now.ids).toEqual([templateId]);
    // The previous default's version moves on, so a designer still open on it
    // cannot take the role back with an old draft.
    const previous = await withDb(async (client) => {
      const result = await client.query(
        `SELECT "version" FROM "CardTemplate" WHERE "id" = $1`,
        [previousDefault.ids[0]],
      );
      return result.rows[0] as { version: number };
    });
    expect(previous.version).toBe(previousDefault.version + 1);

    await page.reload();
    await expect(page.getByRole("button", { name: "Arquivar modelo" })).toHaveCount(0);
  });

  test("every change is audited", async () => {
    expect(await templateAuditActions(templateId)).toEqual([
      "cards.template.create",
      "cards.template.update",
      "cards.template.archive",
      "cards.template.restore",
      "cards.template.update",
    ]);
  });

  test("employees cannot open the templates", async ({ browser }) => {
    const page = await signInAs(browser, employee!);
    for (const path of [
      "/admin/cards/templates",
      `/admin/cards/templates/${templateId}`,
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(403);
    }
    await page.context().close();
  });
});
