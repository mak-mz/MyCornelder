import type { Browser, Page } from "@playwright/test";
import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import {
  type TestEmployee,
  challengeByTitle,
  cleanup,
  createParticipationChallenge,
  createTestEmployee,
  ledgerFor,
  silenceChallenge,
  withDb,
} from "./play-db";

/**
 * CdM Play journeys (spec §16): permissions, challenge creation, quizzes,
 * participation and validation, XP awarded once, badges, levels, leaderboard,
 * corrections and database integrity. A throw-away employee does all the
 * participating; everything created here is deleted afterwards.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

const MARKER = `e2e${Date.now().toString(36)}`;
const QUIZ_TITLE = `E2E Quiz Porto da Beira ${MARKER}`;
const STARTED_AT = new Date();

/** datetime-local value in Maputo time (UTC+2), offset by hours from now. */
function maputoLocal(hoursFromNow: number): string {
  return new Date(Date.now() + (hoursFromNow + 2) * 3_600_000).toISOString().slice(0, 16);
}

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

test.describe("CdM Play", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let employee: TestEmployee | null = null;
  let employeePage: Page | null = null;
  const challengeIds: string[] = [];
  let quizSlug = "";
  let participation = { id: "", slug: "", title: "" };

  test.beforeAll(async () => {
    employee = await createTestEmployee(MARKER);
    participation = await createParticipationChallenge(MARKER);
    challengeIds.push(participation.id);
  });

  test.afterAll(async () => {
    await employeePage?.context().close();
    const quiz = await challengeByTitle(QUIZ_TITLE);
    if (quiz && !challengeIds.includes(quiz.id)) challengeIds.push(quiz.id);
    await cleanup(MARKER, employee?.id ?? null, challengeIds, STARTED_AT);
    const leftovers = await withDb((client) =>
      client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "gamification_challenges" WHERE "title" LIKE $1`,
        [`%${MARKER}%`],
      ),
    );
    expect(leftovers.rows[0]?.n).toBe(0);
  });

  test("an employee sees CdM Play but not its administration", async ({ browser }) => {
    employeePage = await signInAs(browser, employee!);
    await employeePage.goto("/play");
    await expect(
      employeePage.getByRole("heading", { name: "CdM Play", level: 1 }),
    ).toBeVisible();
    await expect(
      employeePage.getByText("Participar. Aprender. Conquistar."),
    ).toBeVisible();
    await expect(employeePage.getByRole("link", { name: "Gestão" })).toHaveCount(0);

    for (const path of ["/play/admin", "/play/admin/submissions", "/play/admin/points"]) {
      const response = await employeePage.goto(path);
      expect(response?.status(), path).toBe(403);
    }
    const exportResponse = await employeePage.request.get(
      "/play/admin/reports/export?period=all",
    );
    expect(exportResponse.status()).toBe(403);
  });

  test("an administrator creates and publishes a quiz challenge", async ({ page }) => {
    await page.goto("/play/admin/challenges/new");
    await waitForInteractive(page);
    await page.getByLabel("Título").fill(QUIZ_TITLE);
    await page
      .getByLabel("Descrição")
      .fill("Quantas perguntas sobre o Porto da Beira consegue acertar?");
    await page.getByLabel("Categoria").selectOption({ label: "Conhecimento CdM" });
    await page.getByLabel("Tipo de desafio").selectOption("QUIZ");
    await page
      .getByLabel("Regra de pontuação")
      .selectOption({ label: "Concluir um quiz de conhecimento (100 XP)" });
    await page.getByLabel("Início").fill(maputoLocal(-1));
    await page.getByLabel("Fim", { exact: true }).fill(maputoLocal(24 * 7));
    await page.getByRole("button", { name: "Criar rascunho" }).click();
    await expect(page).toHaveURL(/\/play\/admin\/challenges\/[^/]+\?notice=saved/);

    const created = await challengeByTitle(QUIZ_TITLE);
    expect(created).not.toBeNull();
    challengeIds.push(created!.id);
    quizSlug = created!.slug;
    // Pre-claim the notices so the suite never notifies real employees.
    await silenceChallenge(created!.id);

    // Publishing a quiz without questions is refused.
    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await expect(
      page.getByText("Adicione pelo menos uma pergunta antes de publicar o quiz."),
    ).toBeVisible();

    const newQuestion = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Adicionar pergunta" }) });
    const addQuestion = async (
      prompt: string,
      options: string[],
      correct: number,
      kind = "SINGLE_CHOICE",
    ) => {
      await waitForInteractive(page);
      await newQuestion.getByRole("textbox", { name: "Pergunta" }).fill(prompt);
      await newQuestion.getByLabel("Tipo de pergunta").selectOption(kind);
      for (const [index, option] of options.entries()) {
        await newQuestion.getByLabel(`Opção ${index + 1}`, { exact: true }).fill(option);
      }
      await newQuestion.getByLabel("Resposta certa").selectOption(String(correct));
      await newQuestion.getByRole("button", { name: "Adicionar pergunta" }).click();
      await expect(page.locator("summary").filter({ hasText: prompt })).toBeVisible();
    };
    await addQuestion(
      "Em que cidade fica o terminal de contentores da CdM?",
      ["Beira", "Nampula"],
      0,
    );
    await addQuestion(
      "O EPI é obrigatório na zona operacional.",
      ["Verdadeiro", "Falso"],
      0,
      "TRUE_FALSE",
    );

    await page.getByRole("button", { name: "Publicar", exact: true }).click();
    await expect(page.getByText("Desafio publicado.")).toBeVisible();
  });

  test("a failed quiz gives no XP; passing awards XP and badges once", async () => {
    const page = employeePage!;
    await page.goto(`/play/challenges/${quizSlug}`);
    await waitForInteractive(page);
    await page.getByLabel("Nampula").check();
    await page.getByLabel("Falso").check();
    await page.getByRole("button", { name: "Enviar respostas" }).click();
    await expect(page.getByText("Ainda não foi desta vez")).toBeVisible();
    expect((await ledgerFor(employee!.id)).entries).toHaveLength(0);

    await page.reload();
    await waitForInteractive(page);
    await expect(page.getByText(/1 de 3 tentativas usadas/)).toBeVisible();
    await page.getByLabel("Beira", { exact: true }).check();
    await page.getByLabel("Verdadeiro").check();
    await page.getByRole("button", { name: "Enviar respostas" }).click();
    await expect(page.getByText("Parabéns, passou no quiz!")).toBeVisible();
    await expect(page.getByText(/Ganhou 100 XP\./)).toBeVisible();

    await page.reload();
    await expect(
      page.getByText("Desafio concluído. Os pontos já foram atribuídos."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Enviar respostas" })).toHaveCount(0);

    const ledger = await ledgerFor(employee!.id);
    expect(ledger.entries).toHaveLength(1);
    expect(ledger.entries[0]?.points).toBe(100);
    expect(ledger.profile?.totalXp).toBe(100);
    expect(ledger.badges).toEqual(
      expect.arrayContaining(["primeiro-passo", "conhecedor-cdm"]),
    );

    await page.goto("/play/achievements");
    const firstStep = page.getByRole("listitem").filter({ hasText: "Primeiro Passo" });
    await expect(firstStep.getByText(/Conquistada a/)).toBeVisible();
  });

  test("a participation cannot be submitted twice, even from two tabs", async () => {
    const first = employeePage!;
    const second = await first.context().newPage();
    for (const tab of [first, second]) {
      await tab.goto(`/play/challenges/${participation.slug}`);
      await waitForInteractive(tab);
    }
    await first
      .getByLabel("Comentário (opcional)")
      .fill(`Doei sangue no Hospital Central ${MARKER}`);
    await first.getByRole("button", { name: "Registar participação" }).click();
    await expect(first.getByText(/Participação registada\./)).toBeVisible();

    await second.getByRole("button", { name: "Registar participação" }).click();
    await expect(
      second.getByText("Já existe uma participação sua neste desafio."),
    ).toBeVisible();
    await second.close();

    await withDb(async (client) => {
      const rows = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM "gamification_participations"
         WHERE "challengeId" = $1 AND "userId" = $2`,
        [participation.id, employee!.id],
      );
      expect(rows.rows[0]?.n).toBe(1);
    });
    // Nothing is awarded before validation.
    expect((await ledgerFor(employee!.id)).profile?.totalXp).toBe(100);
  });

  test("a validator approves the participation: XP once and a new level", async ({
    page,
  }) => {
    await page.goto("/play/admin/submissions");
    await waitForInteractive(page);
    const card = page
      .getByRole("listitem")
      .filter({ hasText: participation.title })
      .filter({ hasText: employee!.displayName });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Confirmar decisão" }).click();
    await expect(card).toHaveCount(0);

    const ledger = await ledgerFor(employee!.id);
    expect(ledger.entries).toHaveLength(2);
    expect(ledger.profile?.totalXp).toBe(250);
    // 250 XP reaches Explorador, level 2.
    expect(ledger.profile?.currentLevelOrder).toBe(2);

    const progress = employeePage!;
    await progress.goto("/play/progress");
    await expect(progress.getByText("Nível actual: Explorador · 250 XP")).toBeVisible();
    await expect(progress.getByRole("cell", { name: "+150" })).toBeVisible();
  });

  test("the leaderboard ranks verified points and respects privacy", async ({
    browser,
  }) => {
    const page = employeePage!;
    await page.goto("/play/leaderboard?period=month");
    await expect(page.getByText(/A sua posição: \d+\.º com 250 XP\./)).toBeVisible();
    await expect(
      page.getByRole("row").filter({ hasText: employee!.displayName }),
    ).toBeVisible();

    await page.goto("/play/progress");
    await page.getByRole("button", { name: "Não mostrar o meu nome" }).click();
    await expect(page.getByText("Preferência de privacidade guardada.")).toBeVisible();

    const admin = await browser.newContext({
      storageState: ADMIN_STORAGE_STATE,
      locale: "pt-PT",
    });
    const adminPage = await admin.newPage();
    await adminPage.goto("/play/leaderboard?period=month");
    await expect(
      adminPage.getByRole("row").filter({ hasText: employee!.displayName }),
    ).toHaveCount(0);
    await admin.close();

    await page.getByRole("button", { name: "Mostrar o meu nome" }).click();
    await expect(page.getByText("Preferência de privacidade guardada.")).toBeVisible();
  });

  test("an administrator corrects XP with an adjustment entry", async ({ page }) => {
    await page.goto(`/play/admin/employees/${employee!.id}`);
    await waitForInteractive(page);
    await page.locator("summary", { hasText: "Corrigir" }).first().click();
    const form = page.locator("details[open]");
    await form.getByLabel("Ajuste (XP)").fill("-50");
    await form.getByLabel("Motivo da correcção").fill(`Correcção de teste ${MARKER}`);
    await form.getByRole("button", { name: "Registar correcção" }).click();
    await expect(page.getByText("Correcção registada.")).toBeVisible();

    const ledger = await ledgerFor(employee!.id);
    expect(ledger.entries).toHaveLength(3);
    expect(ledger.entries.map((entry) => entry.points)).toEqual([100, 150, -50]);
    expect(ledger.profile?.totalXp).toBe(200);
  });

  test("the database refuses edits and second awards for one participation", async () => {
    const ledger = await ledgerFor(employee!.id);
    const awarded = ledger.entries.find((entry) => entry.participationId);
    expect(awarded).toBeDefined();
    await withDb(async (client) => {
      await expect(
        client.query(`UPDATE "gamification_points" SET "points" = 9999 WHERE "id" = $1`, [
          awarded!.id,
        ]),
      ).rejects.toThrow(/append-only/);
      await expect(
        client.query(
          `INSERT INTO "gamification_points"
             ("id", "userId", "points", "source", "participationId", "description")
           VALUES ($1, $2, 100, 'CHALLENGE', $3, 'duplicate')`,
          [`dup${MARKER}`, employee!.id, awarded!.participationId],
        ),
      ).rejects.toThrow(/unique|duplicate/i);
    });
  });

  test("the administration dashboard, reports and export work", async ({ page }) => {
    await page.goto("/play/admin");
    await expect(page.getByText("XP distribuído")).toBeVisible();
    await page.goto("/play/admin/reports?period=month");
    await expect(page.getByRole("cell", { name: new RegExp(QUIZ_TITLE) })).toBeVisible();
    const exported = await page.request.get("/play/admin/reports/export?period=month");
    expect(exported.status()).toBe(200);
    expect(exported.headers()["content-type"]).toContain("spreadsheetml");
  });
});

test.describe("CdM Play layout", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");

  const paths = [
    "/play",
    "/play/challenges",
    "/play/leaderboard",
    "/play/achievements",
    "/play/progress",
    "/play/rules",
    "/play/admin",
  ];
  for (const path of paths) {
    test(`${path} renders without horizontal scrolling`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole("navigation", { name: "Secções do CdM Play" }),
      ).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
