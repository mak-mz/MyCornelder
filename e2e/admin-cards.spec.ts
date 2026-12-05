import { cardAuditActions, findCard, removeCardHolder, removeCards } from "./cards-db";
import { ADMIN_STORAGE_STATE, expect, signInAs, test } from "./helpers";
import { type TestEmployee, createTestEmployee, withDb } from "./play-db";

/**
 * CdM Cards, Phase 5: an administrator issues a card to a throw-away
 * employee, suspends and restores it, and reissues it at a new address.
 */
const MARKER = `e2e${Date.now().toString(36)}`;

async function consentRequests(
  userId: string,
): Promise<{ title: string; href: string }[]> {
  return withDb(async (client) => {
    const result = await client.query(
      `SELECT title, href FROM "Notification"
       WHERE "userId" = $1 AND type = 'SYSTEM' AND href = '/profile/card'`,
      [userId],
    );
    return result.rows as { title: string; href: string }[];
  });
}

test.describe("Card administration", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");
  test.use({ storageState: ADMIN_STORAGE_STATE });

  let employee: TestEmployee | null = null;
  let firstCardId = "";
  let firstSlug = "";
  let reissuedCardId = "";

  test.beforeAll(async () => {
    await withDb((client) =>
      client.query(
        `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('cards.enabled', 'true', now())
         ON CONFLICT (key) DO UPDATE SET value = 'true', "updatedAt" = now()`,
      ),
    );
    employee = await createTestEmployee(MARKER);
  });

  test.afterAll(async () => {
    await removeCards([firstCardId, reissuedCardId].filter(Boolean));
    if (employee) await removeCardHolder(employee.id);
  });

  test("issuing to a ticked person creates a draft card; repeating issues nothing", async ({
    page,
  }) => {
    await page.goto(`/admin/cards/people?q=${encodeURIComponent(employee!.email)}`);
    await page.getByLabel(`Seleccionar ${employee!.displayName}`).check();
    await page.getByRole("button", { name: "Emitir aos seleccionados" }).click();
    await expect(page.getByText("1 cartão emitido.")).toBeVisible();

    const card = await findCard({ userId: employee!.id });
    expect(card?.status).toBe("DRAFT");
    firstCardId = card!.id;
    firstSlug = card!.slug;
    // The employee is asked to review and publish it (cards are on).
    expect(await consentRequests(employee!.id)).toEqual([
      { title: "O seu cartão de visita digital está pronto", href: "/profile/card" },
    ]);

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: /Emitir a todos sem cartão/ }).click();
    await expect(page.getByText(/Nenhum cartão emitido/)).toBeVisible();
    expect((await findCard({ userId: employee!.id }))?.id).toBe(firstCardId);
  });

  test("a card can be suspended and restored", async ({ page }) => {
    await page.goto(`/admin/cards/${firstCardId}`);
    // The address to write on NFC tags, so their taps are counted.
    await expect(page.getByText(`/c/${firstSlug}?s=nfc`)).toBeVisible();
    await page.getByRole("button", { name: "Suspender" }).click();
    await expect(page.getByRole("button", { name: "Reactivar" })).toBeVisible();
    expect((await findCard({ id: firstCardId }))?.status).toBe("SUSPENDED");
    // A suspended card is not reissued.
    await expect(
      page.getByRole("button", { name: "Reemitir com novo endereço" }),
    ).toHaveCount(0);
    await expect(page.getByText(/reactive-o ou revogue-o primeiro/)).toBeVisible();

    await page.getByRole("button", { name: "Reactivar" }).click();
    await expect(page.getByRole("button", { name: "Suspender" })).toBeVisible();
    // Never published, so it comes back as a draft.
    expect((await findCard({ id: firstCardId }))?.status).toBe("DRAFT");
  });

  test("reissuing gives a new address and retires the old card", async ({ page }) => {
    await page.goto(`/admin/cards/${firstCardId}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Reemitir com novo endereço" }).click();
    await expect(page.getByText(/Cartão reemitido/)).toBeVisible();

    const current = await findCard({ userId: employee!.id });
    reissuedCardId = current!.id;
    expect(reissuedCardId).not.toBe(firstCardId);
    expect(current?.slug).not.toBe(firstSlug);
    expect(current?.status).toBe("DRAFT");
    await expect(page).toHaveURL(new RegExp(`/admin/cards/${reissuedCardId}`));

    const old = await findCard({ id: firstCardId });
    expect(old).toMatchObject({ userId: null, status: "REVOKED", slug: firstSlug });
  });

  test("every change is audited", async () => {
    expect(await cardAuditActions(firstCardId)).toEqual([
      "cards.issue",
      "cards.suspend",
      "cards.restore",
      "cards.reissue",
    ]);
    expect(await cardAuditActions(reissuedCardId)).toEqual(["cards.issue"]);
  });

  test("employees cannot open card administration", async ({ browser }) => {
    const page = await signInAs(browser, employee!);
    for (const path of ["/admin/cards", "/admin/cards/people", "/admin/cards/qr-sheet"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(403);
    }
    await page.context().close();
  });
});
