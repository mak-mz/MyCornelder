import sharp from "sharp";
import { type Browser, type Page } from "@playwright/test";
import { ADMIN_STORAGE_STATE, waitForInteractive, expect, test } from "./helpers";

/**
 * Shell and engagement features: collapsible menu, top bar (clock, language),
 * login carousel and welcome animation, campaigns, birthdays, and account and
 * department deletion. Everything created here is removed again.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

const stamp = Date.now();

function maputoToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maputo" }).format(
    new Date(),
  );
}

async function anonymousPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    locale: "pt-PT",
  });
  return context.newPage();
}

async function sampleImage(): Promise<Buffer> {
  return sharp({
    create: { width: 1600, height: 900, channels: 3, background: "#2E2E6F" },
  })
    .png()
    .toBuffer();
}

test.describe("shell", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "desktop shell");

  test("the menu collapses to icons and stays collapsed after a reload", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForInteractive(page);
    await page.getByRole("button", { name: "Recolher menu" }).click();
    const sidebar = page.locator("aside").first();
    await expect.poll(async () => (await sidebar.boundingBox())?.width).toBeLessThan(80);

    await page.reload();
    // The clock renders only after hydration: wait for it before clicking.
    await waitForInteractive(page);
    await expect(page.getByRole("button", { name: "Expandir menu" })).toBeVisible();
    await page.getByRole("button", { name: "Expandir menu" }).click();
    await expect
      .poll(async () => (await sidebar.boundingBox())?.width)
      .toBeGreaterThan(200);
  });

  test("the top bar shows the time and switches between Portuguese and English", async ({
    page,
  }) => {
    await page.goto("/");
    await waitForInteractive(page);

    await page.getByRole("button", { name: "EN", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "News", exact: true }).first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "PT", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "Notícias", exact: true }).first(),
    ).toBeVisible();
  });
});

test.describe("engagement administration", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  const birthdayEmail = `aniversario.${stamp}@cornelder.co.mz`;
  const birthdayName = `Festa${stamp}`;

  test("the mission, vision and values rotate at the top of the home page", async ({
    page,
  }) => {
    await page.goto("/");
    const carousel = page.getByRole("region", {
      name: "Missão, visão e valores da Cornelder",
    });
    await expect(carousel).toBeVisible();
    // The old birthday banner is gone: congratulations live in the spotlight.
    await expect(page.getByRole("region", { name: /Feliz aniversário/ })).toHaveCount(0);
    await waitForInteractive(page);

    const title = carousel.getByRole("heading", { level: 2 });
    // Each statement has a named tab; values show their poster beside the text.
    await carousel.getByRole("button", { name: "Ver: Segurança" }).click();
    await expect(title).toHaveText("Segurança");
    await expect(carousel.locator('img[src^="/api/media/"]')).toBeVisible();
    await carousel.getByRole("button", { name: "Ver: Visão" }).click();
    await expect(title).toHaveText("A Nossa Visão");
    await carousel.getByRole("button", { name: "Pausar a rotação" }).click();
    await expect(
      carousel.getByRole("button", { name: "Retomar a rotação" }),
    ).toBeVisible();
  });

  test("an administrator adds, hides and deletes a statement", async ({ page }) => {
    const title = `Valor${stamp}`;
    await page.goto("/admin/statements");
    await page.getByLabel("Tipo").selectOption("VALUE");
    await page.getByRole("textbox", { name: "Título" }).fill(title);
    await page.getByRole("textbox", { name: "Texto" }).fill("Texto de teste automático.");
    await page.locator('input[type="file"]').setInputFiles({
      name: "valor.png",
      mimeType: "image/png",
      buffer: await sampleImage(),
    });
    await expect(page.locator('form img[src^="/api/media/"]')).toBeVisible();
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Texto guardado.")).toBeVisible();

    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row.getByText("Visível")).toBeVisible();
    await expect(row.locator('img[src^="/api/media/"]')).toBeVisible();
    await row.getByRole("button", { name: "Ocultar" }).click();
    await expect(row.getByText("Oculto")).toBeVisible();
    await row.getByRole("button", { name: "Eliminar" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: title })).toHaveCount(0);
  });

  test("congratulations sent from the spotlight are kept on the person's profile", async ({
    page,
  }) => {
    await page.goto("/admin/users/new");
    await page.getByRole("textbox", { name: "E-mail" }).fill(birthdayEmail);
    await page.getByRole("textbox", { name: "Nome próprio" }).fill(birthdayName);
    await page.getByRole("textbox", { name: "Apelido" }).fill("Teste");
    await page.getByLabel("Data de nascimento").fill(`1990-${maputoToday().slice(5)}`);
    await page.getByRole("checkbox", { name: /^Colaborador/ }).check();
    await page.getByRole("button", { name: "Criar utilizador" }).click();
    await expect(page.getByText("Utilizador criado.")).toBeVisible();

    await page.goto("/");
    const spotlight = page.getByRole("region", { name: "Destaque de celebrações" });
    await expect(spotlight).toBeVisible();
    await waitForInteractive(page);
    await page
      .getByRole("button", { name: new RegExp(`^${birthdayName} Teste`) })
      .click();
    await expect(spotlight.getByText(`Parabéns, ${birthdayName}!`)).toBeVisible();
    await expect(spotlight.getByText("É hoje!")).toBeVisible();

    await spotlight.getByRole("button", { name: "Dar os parabéns" }).click();
    const wish = `Feliz aniversário, ${birthdayName}! 🎂`;
    await spotlight.getByRole("button", { name: wish }).click();
    await expect(spotlight.getByRole("textbox")).toHaveValue(wish);
    await spotlight.getByRole("button", { name: "Enviar parabéns" }).click();
    await expect(
      spotlight.getByText(`Já deu os parabéns a ${birthdayName}`),
    ).toBeVisible();

    await spotlight.getByRole("link", { name: "1 colega deu os parabéns" }).click();
    await expect(page).toHaveURL(/\/directory\/.+#parabens/);
    await expect(page.getByText("Parabéns recebidos (1)")).toBeVisible();
    await expect(page.getByText(wish)).toBeVisible();
  });

  test("an administrator sets a password and then deletes the account", async ({
    page,
  }) => {
    await page.goto(`/admin/users?q=${encodeURIComponent(birthdayEmail)}`);
    await page.getByRole("link", { name: `${birthdayName} Teste` }).click();

    await page.getByLabel("Nova palavra-passe", { exact: true }).fill("Definida2026x");
    await page.getByLabel("Confirmar palavra-passe").fill("Definida2026x");
    await page.getByRole("button", { name: "Definir palavra-passe" }).click();
    await expect(page.getByText("Palavra-passe definida.")).toBeVisible();

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Apagar conta" }).click();
    await expect(page).toHaveURL(/\/admin\/users\?deleted=1/);
    await expect(page.getByText("Conta apagada.")).toBeVisible();
  });

  test("a department without targeted content can be deleted", async ({ page }) => {
    const name = `Apagar E2E ${stamp}`;
    await page.goto("/admin/departments/new");
    await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
    await page.getByRole("button", { name: "Guardar" }).click();
    await page.getByRole("link", { name }).click();

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Apagar departamento" }).click();
    await expect(page.getByText("Departamento apagado.")).toBeVisible();
    await expect(page.getByRole("cell", { name })).toHaveCount(0);
  });

  test("a login slide appears on the sign-in page, served without a session", async ({
    page,
    browser,
  }) => {
    const title = `Diapositivo ${stamp}`;
    await page.goto("/admin/login-hero");
    await page.locator('input[type="file"]').setInputFiles({
      name: "porto.png",
      mimeType: "image/png",
      buffer: await sampleImage(),
    });
    await expect(page.locator('form img[src^="/api/media/"]')).toBeVisible();
    await page
      .getByRole("textbox", { name: "Título (opcional)", exact: true })
      .fill(title);
    await page.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(page.getByText("Diapositivo adicionado.")).toBeVisible();

    const visitor = await anonymousPage(browser);
    await visitor.goto("/login");
    // New slides go last; jump to it when real slides already exist.
    const dots = visitor.getByRole("button", { name: /^Ir para o diapositivo/ });
    if ((await dots.count()) > 0) await dots.last().click();
    await expect(visitor.getByText(title)).toBeVisible();
    const src = await visitor
      .locator('aside img[src^="/api/media/"]')
      .first()
      .getAttribute("src");
    const media = await visitor.request.get(src ?? "");
    expect(media.status()).toBe(200);
    expect(media.headers()["content-type"]).toBe("image/webp");
    await visitor.context().close();

    await page.reload();
    await page
      .getByRole("listitem")
      .filter({ hasText: title })
      .getByRole("button", { name: "Apagar" })
      .click();
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test("an editor's English version is shown when the interface is in English", async ({
    page,
  }) => {
    const englishTitle = `English headline ${stamp}`;
    await page.goto("/news");
    await page
      .locator('main a[href^="/news/"]:not([href^="/news/manage"])')
      .first()
      .click();
    await page.getByRole("link", { name: "Editar" }).first().click();

    const panel = page.locator("form").filter({
      has: page.getByRole("button", { name: "Guardar inglês" }),
    });
    await panel.getByRole("textbox", { name: "Título" }).fill(englishTitle);
    await panel.getByRole("button", { name: "Guardar inglês" }).click();
    await expect(panel.getByText("Versão em inglês guardada.")).toBeVisible();
    const editUrl = page.url();

    try {
      await page.goto("/news");
      await waitForInteractive(page);
      await page.getByRole("button", { name: "EN", exact: true }).click();
      await expect(page.getByRole("link", { name: englishTitle })).toBeVisible();
      await page.getByRole("button", { name: "PT", exact: true }).click();
      await expect(page.getByRole("link", { name: englishTitle })).toHaveCount(0);
    } finally {
      // Hand the article back to automatic translation.
      await page.goto(editUrl);
      await panel.getByRole("button", { name: "Voltar à tradução automática" }).click();
      await expect(panel.getByText("Versão em inglês guardada.")).toBeVisible();
    }
  });

  test("signing in plays the welcome animation, then opens the intranet", async ({
    browser,
  }) => {
    const visitor = await anonymousPage(browser);
    await visitor.goto("/login");
    await visitor.getByLabel("E-mail").fill(process.env.SEED_ADMIN_EMAIL ?? "");
    await visitor.getByLabel("Palavra-passe").fill(process.env.SEED_ADMIN_PASSWORD ?? "");
    await visitor.getByRole("button", { name: "Entrar" }).click();
    await expect(visitor.getByText("Bem-vindo(a) ao MyCornelder")).toBeVisible();
    // A random mission, vision or value is shown while the intranet opens.
    await expect(visitor.getByRole("status").locator("figcaption")).toHaveText(
      /^(Missão|Visão|Valores)$/,
    );
    await visitor.getByRole("button", { name: "Continuar" }).click();
    await expect(visitor).toHaveURL("/");
    await visitor.context().close();
  });
});
