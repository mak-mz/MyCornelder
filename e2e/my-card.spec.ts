import type { Browser, Page } from "@playwright/test";
import { cardAuditActions, createDraftCard, removeCardHolder } from "./cards-db";
import { expect, test } from "./helpers";
import { type TestEmployee, createTestEmployee, withDb } from "./play-db";

/**
 * CdM Cards, Phase 4: an employee fills in their card, publishes it, and
 * withdraws consent again. A throw-away employee does it all.
 */
const MARKER = `e2e${Date.now().toString(36)}`;
const LINKEDIN = `https://www.linkedin.com/in/teste-${MARKER}`;

async function signInAs(browser: Browser, employee: TestEmployee): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: "pt-PT",
    timezoneId: "Africa/Maputo",
  });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(employee.email);
  await page.getByLabel("Palavra-passe").fill(employee.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/");
  return page;
}

test.describe("My card", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let employee: TestEmployee | null = null;
  let page: Page | null = null;
  const slug = `teste-${MARKER}`;

  test.beforeAll(async ({ browser }) => {
    await withDb((client) =>
      client.query(
        `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('cards.enabled', 'true', now())
         ON CONFLICT (key) DO UPDATE SET value = 'true', "updatedAt" = now()`,
      ),
    );
    employee = await createTestEmployee(MARKER);
    await createDraftCard(employee.id, slug);
    page = await signInAs(browser, employee);
  });

  test.afterAll(async () => {
    await page?.context().close();
    if (employee) await removeCardHolder(employee.id);
  });

  test("the profile has a card tab showing the draft card", async () => {
    await page!.goto("/profile");
    await page!.getByRole("link", { name: "Cartão de visita" }).click();
    await expect(page!).toHaveURL("/profile/card");
    await expect(page!.getByText("Rascunho")).toBeVisible();
    await expect(page!.getByText(/Não publicado/)).toBeVisible();
    await expect(
      page!.getByRole("heading", { name: employee!.displayName }),
    ).toBeVisible();
  });

  test("an invalid link is refused, a valid one shows in the preview and saves", async () => {
    const linkedin = page!.getByLabel("LinkedIn");
    await linkedin.fill("http://insecure.example");
    await page!.getByRole("button", { name: "Guardar" }).click();
    await expect(
      page!.getByText("Use um endereço que comece por https://."),
    ).toBeVisible();

    await linkedin.fill(LINKEDIN);
    await expect(
      page!.getByRole("link", { name: LINKEDIN.replace("https://", "") }),
    ).toBeVisible();
    await page!.getByRole("button", { name: "Guardar" }).click();
    await expect(page!.getByText("Cartão actualizado.")).toBeVisible();
  });

  test("publishing needs the consent tick, then the card is public", async ({
    request,
  }) => {
    const publish = page!.getByRole("button", { name: "Publicar o meu cartão" });
    await expect(publish).toBeDisabled();
    await page!.getByLabel("Compreendo e autorizo a publicação do meu cartão.").check();
    await publish.click();
    await expect(page!.getByText("Cartão publicado.")).toBeVisible();
    await expect(page!.getByText("Activo", { exact: true })).toBeVisible();

    const publicPage = await request.get(`/c/${slug}`);
    expect(publicPage.status()).toBe(200);
    expect(await publicPage.text()).toContain(`teste-${MARKER}`);
  });

  test("withdrawing consent hides the card again", async ({ request }) => {
    await page!.getByRole("button", { name: "Retirar consentimento" }).click();
    await expect(page!.getByText(/Consentimento retirado/)).toBeVisible();
    // Publishing again needs a fresh tick.
    await expect(
      page!.getByLabel("Compreendo e autorizo a publicação do meu cartão."),
    ).not.toBeChecked();
    await expect(
      page!.getByRole("button", { name: "Publicar o meu cartão" }),
    ).toBeDisabled();
    expect((await request.get(`/c/${slug}`)).status()).toBe(404);
  });

  test("every change is audited", async () => {
    expect(await cardAuditActions(employee!.id)).toEqual([
      "cards.overrides.update",
      "cards.consent.grant",
      "cards.consent.withdraw",
    ]);
  });
});
