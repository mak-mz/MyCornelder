import ExcelJS from "exceljs";
import sharp from "sharp";
import { expect, test } from "@playwright/test";
import { ADMIN_STORAGE_STATE } from "./helpers";

/**
 * Profile photos (shown on cards and birthdays) and the Excel employee import.
 * Uses the administrator session from auth.setup.
 */
test.use({ storageState: ADMIN_STORAGE_STATE });

test.describe("people administration", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!process.env.SEED_ADMIN_EMAIL, "SEED_ADMIN_* not set");
  test.skip(({ isMobile }) => isMobile, "data-mutating journeys run on desktop only");

  const stamp = Date.now();
  const newEmail = `importado.${stamp}@cornelder.co.mz`;

  test("an employee uploads a profile photo that appears in the directory", async ({
    page,
  }) => {
    const photo = await sharp({
      create: { width: 640, height: 480, channels: 3, background: "#FF9012" },
    })
      .jpeg()
      .toBuffer();

    await page.goto("/profile");
    await page
      .locator('input[name="photo"]')
      .setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: photo });
    // The cropper opens so the face can be centred; drag it, then save.
    const cropper = page.getByRole("dialog", { name: "Ajustar fotografia" });
    await expect(cropper).toBeVisible();
    const area = cropper.getByRole("application");
    await area.focus();
    await page.keyboard.press("ArrowLeft");
    await cropper.getByRole("button", { name: "Guardar" }).click();
    await expect(cropper).toBeHidden();
    await expect(page.getByRole("button", { name: "Remover" })).toBeVisible();

    const avatar = page.locator('main img[src^="/api/photos/"]').first();
    await expect(avatar).toBeVisible();
    const src = await avatar.getAttribute("src");
    const response = await page.request.get(src ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/webp");
  });

  test("an unsupported file is refused with a clear message", async ({ page }) => {
    await page.goto("/profile");
    await page.locator('input[name="photo"]').setInputFiles({
      name: "foto.gif",
      mimeType: "image/gif",
      buffer: Buffer.from("GIF89a"),
    });
    await expect(page.getByText("Formato não suportado")).toBeVisible();
  });

  test("the import template downloads as a workbook", async ({ page }) => {
    await page.goto("/admin/users/import");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Descarregar modelo" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("modelo-colaboradores.xlsx");
  });

  test("an Excel file creates and updates employees after a preview", async ({
    page,
  }) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Colaboradores");
    sheet.addRow([
      "E-mail *",
      "Nome próprio *",
      "Apelido *",
      "Cargo",
      "Departamento",
      "Localização",
    ]);
    sheet.addRow([
      newEmail,
      "Importado",
      "Teste",
      "Técnico",
      "Recursos Humanos",
      "Porto da Beira",
    ]);
    sheet.addRow([
      "miguel.tembe@cornelder.co.mz",
      "Miguel",
      "Tembe",
      `Analista ${stamp}`,
      "",
      "",
    ]);
    sheet.addRow([
      `erro.${stamp}@cornelder.co.mz`,
      "Erro",
      "Teste",
      "",
      "Marketing Digital",
      "",
    ]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const file = {
      name: "colaboradores.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    };

    await page.goto("/admin/users/import");
    await page.locator('input[name="file"]').setInputFiles(file);
    await page.getByRole("button", { name: "Pré-visualizar" }).click();
    await expect(
      page.getByText("Pré-visualização: 1 a criar, 1 a actualizar, 1 com erros."),
    ).toBeVisible();
    await expect(page.getByText("departamento não encontrado")).toBeVisible();

    await page.getByRole("button", { name: "Importar", exact: true }).click();
    await expect(
      page.getByText("Importação concluída: 1 criados, 1 actualizados, 1 com erros."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Descarregar credenciais/ }),
    ).toBeVisible();

    // The new person can be edited individually like any other account.
    await page.goto(`/admin/users?q=${encodeURIComponent(newEmail)}`);
    await page.getByRole("link", { name: "Importado Teste" }).click();
    await expect(page.getByRole("textbox", { name: "Função" })).toHaveValue("Técnico");
  });
});
