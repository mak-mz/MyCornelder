import type { Page } from "@playwright/test";
import { ADMIN_STORAGE_STATE, expect, test, waitForInteractive } from "./helpers";
import { type TestEmployee, cleanup, createTestEmployee, withDb } from "./play-db";
import { cleanupPulse, signInAs } from "./pulse-helpers";

/**
 * CdM Pulse — Phase 3 (communities and people): creating a private community,
 * invitations, accepting, posting inside it, roles, the last-administrator
 * rule, joining a public community and profile interests and posts.
 * The administrator creates the community; two throw-away employees take
 * part. Everything created is deleted afterwards.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

function letters(length: number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz";
  return Array.from({ length }, () => abc[Math.floor(Math.random() * abc.length)]).join(
    "",
  );
}

const MARKER = `Comm${letters(8)}`;
const COMMUNITY = `Equipa ${MARKER}`;
const STARTED_AT = new Date();

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await waitForInteractive(page);
}

async function communityId(): Promise<string | null> {
  return withDb(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT "id" FROM "PulseGroup" WHERE "name" = $1`,
      [COMMUNITY],
    );
    return rows[0]?.id ?? null;
  });
}

test.describe("CdM Pulse communities", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL || !process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let rui: TestEmployee | null = null;
  let ana: TestEmployee | null = null;
  let ruiPage: Page;
  let anaPage: Page;
  let slug = "";

  test.beforeAll(async ({ browser }, testInfo) => {
    // Mobile projects skip these journeys; do not create users there.
    if (testInfo.project.use.isMobile) return;
    rui = await createTestEmployee(`${MARKER}rui`);
    ana = await createTestEmployee(`${MARKER}ana`);
    ruiPage = await signInAs(browser, rui);
    anaPage = await signInAs(browser, ana);
  });

  test.afterAll(async () => {
    const id = await communityId();
    const ids = [rui?.id, ana?.id].filter((value): value is string => Boolean(value));
    await cleanupPulse(ids, id ? [id] : []);
    if (id) {
      await withDb((client) =>
        client.query(`DELETE FROM "AuditLog" WHERE "entityId" = $1`, [id]),
      );
    }
    await cleanup(`${MARKER}rui`, rui?.id ?? null, [], STARTED_AT);
    await cleanup(`${MARKER}ana`, ana?.id ?? null, [], STARTED_AT);
    await ruiPage?.context().close();
    await anaPage?.context().close();
  });

  test("an employee without permission cannot create a community", async () => {
    const response = await ruiPage.goto("/pulse/communities/new");
    expect(response?.status()).toBe(403);
  });

  test("an administrator creates a private community and invites a colleague", async ({
    page,
  }) => {
    if (!rui) throw new Error("employee not created");
    await open(page, "/pulse/communities/new");
    await page.getByLabel("Nome").fill(COMMUNITY);
    await page.getByLabel("Descrição").fill("Comunidade de teste automático.");
    await page.getByLabel(/^Privada/).check();
    await page.getByRole("button", { name: "Criar comunidade" }).click();
    await expect(page).toHaveURL(/\/pulse\/communities\/equipa-comm/);
    slug = new URL(page.url()).pathname.split("/").pop() ?? "";
    await expect(page.getByRole("heading", { name: COMMUNITY })).toBeVisible();

    await page.getByRole("link", { name: "Gestão" }).click();
    await waitForInteractive(page);
    await page.getByLabel("Procurar colegas").fill(`${MARKER}rui`);
    await page.getByRole("button", { name: new RegExp(rui.displayName) }).click();
    await page.getByRole("button", { name: "Enviar convites" }).click();
    await expect(page.getByText("1 convite enviado.")).toBeVisible();

    const notified = await withDb(async (client) => {
      const { rows } = await client.query(
        `SELECT count(*)::int AS c FROM "Notification" WHERE "userId" = $1 AND "type" = 'PULSE_GROUP'`,
        [rui?.id],
      );
      return rows[0].c as number;
    });
    expect(notified).toBe(1);
  });

  test("the invited colleague sees the invitation but not the posts; others see nothing", async () => {
    await open(ruiPage, `/pulse/communities/${slug}`);
    await expect(ruiPage.getByRole("heading", { name: COMMUNITY })).toBeVisible();
    await expect(ruiPage.getByText("Comunidade privada")).toBeVisible();
    await expect(ruiPage.getByRole("button", { name: "Aceitar convite" })).toBeVisible();

    const outsider = await anaPage.goto(`/pulse/communities/${slug}`);
    expect(outsider?.status()).toBe(404);
  });

  test("after accepting, the colleague posts inside the community", async () => {
    await ruiPage.getByRole("button", { name: "Aceitar convite" }).click();
    await expect(
      ruiPage.getByRole("button", { name: "Sair da comunidade" }),
    ).toBeVisible();
    const box = ruiPage.getByRole("combobox", { name: "Nova publicação" });
    await expect(box).toBeVisible();
    await box.fill(`Primeira mensagem na equipa ${MARKER}`);
    await ruiPage.getByRole("button", { name: "Publicar" }).click();
    await expect(
      ruiPage
        .getByRole("article")
        .filter({ hasText: `Primeira mensagem na equipa ${MARKER}` }),
    ).toBeVisible();
  });

  test("roles: an administrator promotes the colleague, who cannot then leave alone", async ({
    page,
  }) => {
    await open(page, `/pulse/communities/${slug}/members`);
    const row = page.getByRole("listitem", { name: rui?.displayName });
    await row.getByRole("button", { name: "Tornar administrador" }).click();
    await expect(row.getByText("Administrador", { exact: true })).toBeVisible();

    // The creator leaves; the colleague is now the only administrator.
    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Sair da comunidade" }).click();
    await expect(page.getByRole("button", { name: "Sair da comunidade" })).toHaveCount(0);

    await open(ruiPage, `/pulse/communities/${slug}`);
    await expect(ruiPage.getByRole("link", { name: "Gestão" })).toBeVisible();
    ruiPage.once("dialog", (dialog) => void dialog.accept());
    await ruiPage.getByRole("button", { name: "Sair da comunidade" }).click();
    await expect(
      ruiPage.getByText("A comunidade precisa de pelo menos um administrador."),
    ).toBeVisible();
  });

  test("an employee joins and leaves a public community", async () => {
    await open(anaPage, "/pulse/communities/comunidade-geral");
    await anaPage.getByRole("button", { name: "Aderir" }).click();
    await expect(
      anaPage.getByRole("button", { name: "Sair da comunidade" }),
    ).toBeVisible();
    await expect(
      anaPage.getByRole("combobox", { name: "Nova publicação" }),
    ).toBeVisible();
    anaPage.once("dialog", (dialog) => void dialog.accept());
    await anaPage.getByRole("button", { name: "Sair da comunidade" }).click();
    await expect(anaPage.getByRole("button", { name: "Aderir" })).toBeVisible();
  });

  test("profiles show interests and only the posts the viewer may see", async () => {
    if (!rui) throw new Error("employee not created");
    await open(ruiPage, "/profile");
    await ruiPage.getByLabel("Interesses profissionais").fill("Segurança, Inovação");
    await ruiPage.getByRole("button", { name: "Guardar" }).click();
    await expect(ruiPage.getByText("Perfil actualizado.")).toBeVisible();

    await open(ruiPage, `/directory/${rui.id}`);
    const interests = ruiPage.getByRole("list", { name: "Interesses profissionais" });
    await expect(interests.getByText("segurança")).toBeVisible();
    await expect(
      ruiPage.getByText(`Primeira mensagem na equipa ${MARKER}`),
    ).toBeVisible();

    // A colleague outside the private community does not see that post.
    await open(anaPage, `/directory/${rui.id}`);
    await expect(
      anaPage.getByRole("heading", { name: "Publicações recentes no CdM Pulse" }),
    ).toBeVisible();
    await expect(anaPage.getByText(`Primeira mensagem na equipa ${MARKER}`)).toHaveCount(
      0,
    );
  });
});
