import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import { type TestEmployee, cleanup, createTestEmployee, withDb } from "./play-db";
import { signInAs } from "./pulse-helpers";

/**
 * CdM Pulse — Phase 1 (foundation): navigation, responsive layout, the seeded
 * communities and server-side visibility of private communities. Everything
 * this suite creates (one employee, one private community) is deleted after.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

const MARKER = `e2epulse${Date.now().toString(36)}`;
const PRIVATE_GROUP = `Comunidade privada ${MARKER}`;
const STARTED_AT = new Date();

const SEEDED_COMMUNITIES = [
  "Marketing & Comunicação",
  "Recursos Humanos",
  "Operações",
  "Terminal de Contentores",
  "Terminal de Carga Geral",
  "Saúde & Segurança",
  "Porto Saudável",
  "Eventos Corporativos",
  "Desporto & Actividades",
  "Comunidade Geral",
];

test.describe("CdM Pulse layout", () => {
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");

  test("is reachable from the main navigation and shows its sections", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    await waitForInteractive(page);
    if (isMobile) await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.getByRole("link", { name: "CdM Pulse" }).first().click();
    await expect(page).toHaveURL("/pulse");

    await expect(
      page.getByRole("heading", { level: 1, name: "CdM Pulse" }),
    ).toBeVisible();
    await expect(page.getByText("A nossa empresa. A nossa comunidade.")).toBeVisible();

    const tabs = page.getByRole("navigation", { name: "Secções do CdM Pulse" });
    for (const label of [
      "Início",
      "Comunidades",
      "Pessoas",
      "Reconhecimento",
      "Eventos",
    ]) {
      await expect(tabs.getByRole("link", { name: label })).toBeAttached();
    }
    await expect(tabs.getByRole("link", { name: "Início" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    const sidebar = page.getByRole("complementary", { name: "Destaques" });
    for (const heading of [
      "Anúncios importantes",
      "Próximos eventos",
      "Colegas reconhecidos",
      "Comunidades populares",
    ]) {
      await expect(sidebar.getByRole("heading", { name: heading })).toBeVisible();
    }
  });

  test("does not scroll sideways on the page itself", async ({ page }) => {
    await page.goto("/pulse");
    await expect(
      page.getByRole("heading", { level: 1, name: "CdM Pulse" }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("lists the ten initial communities and filters them by name", async ({ page }) => {
    await page.goto("/pulse/communities");
    const list = page.getByRole("list").filter({ hasText: "Comunidade Geral" });
    for (const name of SEEDED_COMMUNITIES) {
      await expect(list.getByRole("heading", { name, exact: true })).toBeVisible();
    }

    await page.getByLabel("Pesquisar comunidades").fill("porto");
    await page.getByLabel("Pesquisar comunidades").press("Enter");
    await expect(page).toHaveURL(/q=porto/);
    await expect(page.getByRole("heading", { name: "Porto Saudável" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Operações", exact: true }),
    ).toHaveCount(0);
  });
});

test.describe("CdM Pulse private communities", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let employee: TestEmployee | null = null;
  const groupId = `e2e_${MARKER}`;

  test.beforeAll(async ({}, testInfo) => {
    // Mobile projects skip these journeys; do not create users there.
    if (testInfo.project.use.isMobile) return;
    employee = await createTestEmployee(MARKER);
    await withDb((client) =>
      client.query(
        `INSERT INTO "PulseGroup" ("id", "slug", "name", "description", "visibility", "updatedAt")
         VALUES ($1, $2, $3, '', 'PRIVATE', CURRENT_TIMESTAMP)`,
        [groupId, groupId.toLowerCase(), PRIVATE_GROUP],
      ),
    );
  });

  test.afterAll(async () => {
    await withDb((client) =>
      client.query(`DELETE FROM "PulseGroup" WHERE "id" = $1`, [groupId]),
    );
    await cleanup(MARKER, employee?.id ?? null, [], STARTED_AT);
  });

  test("an employee cannot see a private community until invited", async ({
    browser,
  }) => {
    if (!employee) throw new Error("employee not created");
    const page = await signInAs(browser, employee);
    await page.goto("/pulse/communities");
    await expect(page.getByRole("heading", { name: "Comunidade Geral" })).toBeVisible();
    await expect(page.getByText(PRIVATE_GROUP)).toHaveCount(0);

    // Invited: the community is listed (to accept), marked "Convidado".
    await withDb((client) =>
      client.query(
        `INSERT INTO "PulseGroupMember" ("groupId", "userId", "status") VALUES ($1, $2, 'INVITED')`,
        [groupId, employee?.id],
      ),
    );
    await page.reload();
    const card = page.getByRole("listitem").filter({ hasText: PRIVATE_GROUP });
    await expect(card).toBeVisible();
    await expect(card.getByText("Convidado", { exact: true })).toBeVisible();
    await page.context().close();
  });

  test("an active member sees the private community", async ({ browser }) => {
    if (!employee) throw new Error("employee not created");
    await withDb((client) =>
      client.query(
        `UPDATE "PulseGroupMember" SET "status" = 'ACTIVE', "joinedAt" = CURRENT_TIMESTAMP
         WHERE "groupId" = $1 AND "userId" = $2`,
        [groupId, employee?.id],
      ),
    );
    const page = await signInAs(browser, employee);
    await page.goto("/pulse/communities");
    const card = page.getByRole("listitem").filter({ hasText: PRIVATE_GROUP });
    await expect(card).toBeVisible();
    await expect(card.getByText("Privada", { exact: true })).toBeVisible();
    await expect(card.getByText("Membro", { exact: true })).toBeVisible();
    await page.context().close();
  });

  test("a community manager (administrator) sees it without being a member", async ({
    page,
  }) => {
    await page.goto(`/pulse/communities?q=${encodeURIComponent(MARKER)}`);
    await expect(page.getByRole("heading", { name: PRIVATE_GROUP })).toBeVisible();
  });
});
