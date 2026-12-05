import { readFile } from "node:fs/promises";
import { expect, test } from "./helpers";
import { type TestCards, cleanupCards, createTestCards } from "./cards-db";

/**
 * CdM Cards, Phase 3: a visitor with no account scans a card's QR code, sees
 * the card and saves the contact. Hidden cards look the same as unknown ones.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const MARKER = `e2e${Date.now().toString(36)}`;
let cards: TestCards;

test.beforeAll(async () => {
  cards = await createTestCards(MARKER);
});

test.afterAll(async () => {
  if (cards) await cleanupCards(cards);
});

test("the scan URL opens the card without signing in", async ({ page }) => {
  const response = await page.goto(`/c/${cards.activeSlug}?s=qr`);
  expect(response?.status()).toBe(200);
  expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  await expect(page).toHaveURL(new RegExp(`/c/${cards.activeSlug}`));
  await expect(page.getByRole("heading", { name: cards.displayName })).toBeVisible();
  await expect(page.getByText("Técnico de Testes")).toBeVisible();
  await expect(page.getByRole("link", { name: "Guardar contacto" })).toBeVisible();
});

test("the card switches to English", async ({ page }) => {
  await page.goto(`/c/${cards.activeSlug}`);
  await page.getByRole("link", { name: "EN" }).click();
  await expect(page.getByRole("link", { name: "Save contact" })).toBeVisible();
});

test("Save contact downloads a valid vCard", async ({ page }) => {
  await page.goto(`/c/${cards.activeSlug}?s=qr`);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Guardar contacto" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("joao-nhauca.vcf");
  const body = await readFile(await download.path(), "utf8");
  expect(body.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
  expect(body).toContain("FN:João Nhaúca");
  expect(body).toContain("N:Nhaúca;João;;;");
  expect(body).toContain(`/c/${cards.activeSlug}`);
  expect(body.trimEnd().endsWith("END:VCARD")).toBe(true);
});

test("draft and unknown cards answer the same 404", async ({ request }) => {
  const draft = await request.get(`/c/${cards.draftSlug}/vcard`);
  const unknown = await request.get(`/c/nobody-${MARKER}/vcard`);
  expect(draft.status()).toBe(404);
  expect(unknown.status()).toBe(404);
  expect(await draft.text()).toBe(await unknown.text());
  expect(draft.headers()["cache-control"]).toBe("no-store");
});

test("a draft card's page says it is unavailable", async ({ page }) => {
  const response = await page.goto(`/c/${cards.draftSlug}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Cartão indisponível" })).toBeVisible();
});

test("QR codes are not served to visitors", async ({ request }) => {
  const response = await request.get(`/api/cards/${cards.activeSlug}/qr.svg`);
  expect(response.status()).toBe(401);
});
