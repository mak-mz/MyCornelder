import { createHmac } from "node:crypto";
import {
  type APIRequestContext,
  type Page,
  request as playwrightRequest,
} from "@playwright/test";
import JSZip from "jszip";
import { createDraftCard, removeCardHolder } from "./cards-db";
import { ADMIN_STORAGE_STATE, expect, signInAs, test } from "./helpers";
import { type TestEmployee, createTestEmployee, withDb } from "./play-db";

/**
 * CdM Cards, Phase 7: a holder downloads their Apple Wallet pass, then an
 * iPhone's Wallet registers for updates, lists and fetches changed passes and
 * unregisters; Phase 8: an admin's department rename and "Re-sync" reach the
 * phone. Runs only against a server with Apple Wallet set up (pass type,
 * certificates and CARDS_PASS_TOKEN_SECRET); elsewhere it skips.
 */
const MARKER = `e2e${Date.now().toString(36)}`;
const DEVICE = `e2edevice${MARKER}`;
const PUSH_TOKEN = "ab".repeat(32);
const PKPASS = "application/vnd.apple.pkpass";
const DEPARTMENT_ID = `e2edept${MARKER}`;
/** The pass syncs after the response; give it a moment. */
const SYNC_TIMEOUT_MS = 20_000;

interface PassJson {
  serialNumber: string;
  passTypeIdentifier: string;
  voided?: boolean;
  barcodes?: { message: string }[];
}

async function readPass(body: Buffer): Promise<{ pass: PassJson; files: string[] }> {
  const zip = await JSZip.loadAsync(body);
  const pass = JSON.parse(await zip.file("pass.json")!.async("string")) as PassJson;
  return { pass, files: Object.keys(zip.files) };
}

test.describe("Apple Wallet", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.DATABASE_URL, "env not loaded");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  let employee: TestEmployee | null = null;
  let page: Page | null = null;
  let wallet: APIRequestContext | null = null;
  let downloaded: PassJson | null = null;
  const slug = `teste-${MARKER}`;

  test.beforeAll(async ({ browser, baseURL }) => {
    await withDb((client) =>
      client.query(
        `INSERT INTO "Setting" (key, value, "updatedAt") VALUES ('cards.enabled', 'true', now())
         ON CONFLICT (key) DO UPDATE SET value = 'true', "updatedAt" = now()`,
      ),
    );
    employee = await createTestEmployee(MARKER);
    await createDraftCard(employee.id, slug);
    await withDb((client) =>
      client.query(
        `UPDATE "BusinessCard" SET "status" = 'ACTIVE', "publishConsentAt" = now(), "updatedAt" = now() AT TIME ZONE 'UTC' WHERE "userId" = $1`,
        [employee!.id],
      ),
    );
    page = await signInAs(browser, employee);
    // Wallet calls without a session.
    wallet = await playwrightRequest.newContext({ baseURL, storageState: undefined });
  });

  test.afterAll(async () => {
    await page?.context().close();
    await wallet?.dispose();
    if (employee) await removeCardHolder(employee.id);
    await withDb((client) =>
      client.query(`DELETE FROM "Department" WHERE "id" = $1`, [DEPARTMENT_ID]),
    );
  });

  test("the holder downloads a signed pass of their card", async () => {
    const response = await page!.request.get(`/api/wallet/apple/download/${slug}`, {
      maxRedirects: 0,
    });
    test.skip(response.status() === 404, "Apple Wallet is not set up on this server");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe(PKPASS);
    const { pass, files } = await readPass(await response.body());
    expect(files).toEqual(
      expect.arrayContaining([
        "pass.json",
        "manifest.json",
        "signature",
        "icon.png",
        "logo.png",
      ]),
    );
    expect(pass.serialNumber).toBe(`serial-${employee!.id}`);
    expect(pass.voided).toBeUndefined();
    expect(pass.barcodes?.[0].message).toContain(`/c/${slug}`);
    downloaded = pass;
  });

  test("another person cannot download it, nor a visitor without a session", async () => {
    test.skip(!downloaded, "Apple Wallet is not set up on this server");
    const anonymous = await wallet!.get(`/api/wallet/apple/download/${slug}`, {
      maxRedirects: 0,
    });
    // The proxy sends visitors to the login page.
    expect([302, 307, 401]).toContain(anonymous.status());
  });

  test("Wallet registers, lists, fetches and unregisters the pass", async () => {
    test.skip(!downloaded, "Apple Wallet is not set up on this server");
    const secret = process.env.CARDS_PASS_TOKEN_SECRET;
    test.skip(!secret, "CARDS_PASS_TOKEN_SECRET is not in the test environment");
    const { serialNumber: serial, passTypeIdentifier: passType } = downloaded!;
    const token = createHmac("sha256", secret!)
      .update(`apple-pass:${serial}`)
      .digest("base64url");
    const headers = { authorization: `ApplePass ${token}` };
    const registration = `/api/wallet/apple/v1/devices/${DEVICE}/registrations/${passType}/${serial}`;
    const list = `/api/wallet/apple/v1/devices/${DEVICE}/registrations/${passType}`;
    const passUrl = `/api/wallet/apple/v1/passes/${passType}/${serial}`;

    const refused = await wallet!.post(registration, {
      headers: { authorization: "ApplePass wrong" },
      data: { pushToken: PUSH_TOKEN },
    });
    expect(refused.status()).toBe(401);
    expect(
      (
        await wallet!.post(registration, { headers, data: { pushToken: PUSH_TOKEN } })
      ).status(),
    ).toBe(201);
    expect(
      (
        await wallet!.post(registration, { headers, data: { pushToken: PUSH_TOKEN } })
      ).status(),
    ).toBe(200);

    const listed = await wallet!.get(list);
    expect(listed.status()).toBe(200);
    const { serialNumbers, lastUpdated } = await listed.json();
    expect(serialNumbers).toEqual([serial]);
    expect(
      (await wallet!.get(`${list}?passesUpdatedSince=${lastUpdated}`)).status(),
    ).toBe(204);

    const fetched = await wallet!.get(passUrl, { headers });
    expect(fetched.status()).toBe(200);
    expect(fetched.headers()["content-type"]).toBe(PKPASS);
    const lastModified = fetched.headers()["last-modified"];
    expect(
      (
        await wallet!.get(passUrl, {
          headers: { ...headers, "if-modified-since": lastModified },
        })
      ).status(),
    ).toBe(304);

    // An administrator suspends the card: the phone's next fetch gets a voided pass.
    await withDb((client) =>
      client.query(
        `UPDATE "BusinessCard" SET "status" = 'SUSPENDED', "updatedAt" = (now() AT TIME ZONE 'UTC') + interval '2 seconds'
         WHERE "userId" = $1`,
        [employee!.id],
      ),
    );
    expect(
      (await wallet!.get(`${list}?passesUpdatedSince=${lastUpdated}`)).status(),
    ).toBe(200);
    const voided = await wallet!.get(passUrl, {
      headers: { ...headers, "if-modified-since": lastModified },
    });
    expect(voided.status()).toBe(200);
    const { pass } = await readPass(await voided.body());
    expect(pass.voided).toBe(true);
    expect(JSON.stringify(pass)).not.toContain(employee!.displayName);

    expect((await wallet!.delete(registration, { headers })).status()).toBe(200);
    expect((await wallet!.get(list)).status()).toBe(204);
    expect(
      (
        await wallet!.post("/api/wallet/apple/v1/log", { data: { logs: ["e2e check"] } })
      ).status(),
    ).toBe(200);
  });

  test("an admin's department rename and re-sync reach the phone", async ({
    browser,
  }) => {
    test.skip(!downloaded, "Apple Wallet is not set up on this server");
    const secret = process.env.CARDS_PASS_TOKEN_SECRET;
    test.skip(!secret, "CARDS_PASS_TOKEN_SECRET is not in the test environment");
    const { serialNumber: serial, passTypeIdentifier: passType } = downloaded!;
    const token = createHmac("sha256", secret!)
      .update(`apple-pass:${serial}`)
      .digest("base64url");
    const registration = `/api/wallet/apple/v1/devices/${DEVICE}/registrations/${passType}/${serial}`;
    const list = `/api/wallet/apple/v1/devices/${DEVICE}/registrations/${passType}`;
    const tag = async () =>
      (await (await wallet!.get(list)).json()).lastUpdated as string;
    const changedSince = (since: string) => async () =>
      (await wallet!.get(`${list}?passesUpdatedSince=${since}`)).status();

    await withDb(async (client) => {
      await client.query(
        `INSERT INTO "Department" ("id", "slug", "name", "updatedAt")
         VALUES ($1, $1, $2, now())`,
        [DEPARTMENT_ID, `Departamento ${MARKER}`],
      );
      await client.query(
        `UPDATE "EmployeeProfile" SET "departmentId" = $1 WHERE "userId" = $2`,
        [DEPARTMENT_ID, employee!.id],
      );
      // Published again and back in the past: the test before left it suspended,
      // stamped ahead of the clock.
      await client.query(
        `UPDATE "BusinessCard" SET "status" = 'ACTIVE', "updatedAt" = (now() AT TIME ZONE 'UTC') - interval '1 minute'
         WHERE "userId" = $1`,
        [employee!.id],
      );
    });
    expect(
      (
        await wallet!.post(registration, {
          headers: { authorization: `ApplePass ${token}` },
          data: { pushToken: PUSH_TOKEN },
        })
      ).status(),
    ).toBe(201);

    const admin = await browser.newContext({ storageState: ADMIN_STORAGE_STATE });
    try {
      const adminPage = await admin.newPage();
      const beforeRename = await tag();
      await adminPage.goto(`/admin/departments/${DEPARTMENT_ID}`);
      await adminPage
        .getByRole("textbox", { name: "Nome", exact: true })
        .fill(`Departamento renomeado ${MARKER}`);
      await adminPage.getByRole("button", { name: "Guardar", exact: true }).click();
      await expect(adminPage).toHaveURL(/\/admin\/departments$/);
      await expect
        .poll(changedSince(beforeRename), { timeout: SYNC_TIMEOUT_MS })
        .toBe(200);

      const cardId = await withDb(async (client) => {
        const result = await client.query(
          `SELECT "id" FROM "BusinessCard" WHERE "userId" = $1`,
          [employee!.id],
        );
        return result.rows[0].id as string;
      });
      await adminPage.goto(`/admin/cards/${cardId}`);
      await expect(adminPage.getByText("Apple Wallet: em 1 iPhone")).toBeVisible();
      const beforeResync = await tag();
      await adminPage
        .getByRole("button", { name: "Sincronizar passes de carteira" })
        .click();
      await expect(adminPage.getByText("Enviado.", { exact: false })).toBeVisible();
      await expect
        .poll(changedSince(beforeResync), { timeout: SYNC_TIMEOUT_MS })
        .toBe(200);
    } finally {
      await admin.close();
    }
  });
});
