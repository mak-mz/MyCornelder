import { ADMIN_STORAGE_STATE, expect, test } from "./helpers";

/**
 * Phase 3 journeys: events + RSVP, services, anonymous feedback and review,
 * recognition, notifications. Uses the administrator session from auth.setup.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

test.describe("phase 3 modules", () => {
  // These journeys mutate shared data (RSVPs, feedback, notifications) for the
  // same admin account, so they run once, in order, on desktop only.
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  test("event list opens an event and records an RSVP", async ({ page }) => {
    await page.goto("/events");
    await page.getByRole("link", { name: /Formação: Política de Segurança/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Formação");
    await page.getByRole("button", { name: "Vou", exact: true }).click();
    await expect(page.getByText("Resposta registada.")).toBeVisible();
    await expect(page.getByText(/Confirmados \(\d+\)/)).toBeVisible();
  });

  test("calendar view renders the month grid", async ({ page }) => {
    await page.goto("/events?view=calendar");
    await expect(page.getByRole("link", { name: "Mês seguinte" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Formação|Reunião/ }).first(),
    ).toBeVisible();
  });

  test("services are grouped by category", async ({ page }) => {
    await page.goto("/services");
    await expect(page.getByRole("heading", { name: "Recursos Humanos" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Service Desk de TI/ })).toHaveAttribute(
      "target",
      "_blank",
    );
  });

  test("anonymous feedback is never linked to the author", async ({ page }) => {
    const subject = `Sugestão anónima ${Date.now()}`;
    await page.goto("/feedback/new");
    await page.getByLabel("Assunto").fill(subject);
    await page
      .getByLabel("Mensagem")
      .fill("Seria útil ter mais bancos na zona de descanso do terminal.");
    await page.getByLabel("Enviar anonimamente").check();
    await page.getByRole("button", { name: "Enviar feedback" }).click();

    // Confirmation with a reference, and not listed under "my feedback".
    await expect(page.getByText(/referência FB-\d{4}-\d{5}/)).toBeVisible();
    await expect(page.getByRole("link", { name: subject })).toHaveCount(0);

    // Reviewers see it marked anonymous, with no author and no reply option.
    // The queue lists the oldest first, so page forward to the new item.
    await page.goto("/feedback/review");
    const row = page.getByRole("row").filter({ hasText: subject });
    for (let pageTurns = 0; pageTurns < 20 && (await row.count()) === 0; pageTurns += 1) {
      const next = page.getByRole("link", { name: "Seguinte" });
      if ((await next.count()) === 0) break;
      await next.click();
      await page.waitForLoadState("domcontentloaded");
    }
    await expect(row.getByText("Anónimo")).toBeVisible();
    await row.getByRole("link", { name: subject }).click();
    // The author line shows only "Submissão anónima" — never a name.
    await expect(page.getByText(/^Submissão anónima · /)).toBeVisible();
    await expect(page.getByText(/só é possível registar notas internas/)).toBeVisible();
  });

  test("named feedback opens its own page and is listed for the submitter", async ({
    page,
  }) => {
    const subject = `Pergunta ${Date.now()}`;
    await page.goto("/feedback/new");
    await page.getByLabel("Assunto").fill(subject);
    await page
      .getByLabel("Mensagem")
      .fill("Quando abre a nova cantina do edifício administrativo?");
    await page.getByRole("button", { name: "Enviar feedback" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(subject);

    await page.goto("/feedback");
    await expect(page.getByRole("link", { name: subject })).toBeVisible();
  });

  test("recognition from a moderator is published straight to the wall", async ({
    page,
  }) => {
    const title = `Obrigado pela dedicação ${Date.now()}`;
    await page.goto("/recognition");
    await page.getByLabel("Para").selectOption({ label: "Luísa Cossa" });
    await page.getByLabel("Mensagem curta").fill(title);
    await page.getByRole("button", { name: "Publicar reconhecimento" }).click();
    await expect(page.getByText("Publicado no mural.")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  });

  test("notifications page supports mark-all-read", async ({ page }) => {
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Notificações");
    const markAll = page.getByRole("button", { name: "Marcar todas como lidas" });
    if (await markAll.isVisible()) {
      await markAll.click();
      await expect(markAll).toHaveCount(0);
    }
  });
});
