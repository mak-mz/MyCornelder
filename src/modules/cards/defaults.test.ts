import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EMPLOYEE_PERMISSIONS,
  PERMISSIONS,
  ROLES,
} from "@/modules/authorization/permissions";
import { BOOLEAN_SETTINGS } from "@/modules/settings/defaults";
import { CARD_PERMISSION_KEYS, DEFAULT_CARD_TEMPLATE } from "./defaults";
import { brandSchema, fieldsSchema, qrSchema, walletSchema } from "./schemas";

const MIGRATIONS_DIR = join(process.cwd(), "prisma", "migrations");

function cardsMigrationSql(): string {
  const dir = readdirSync(MIGRATIONS_DIR).find((name) => name.endsWith("_cdm_cards"));
  if (!dir) throw new Error("cdm_cards migration not found");
  return readFileSync(join(MIGRATIONS_DIR, dir, "migration.sql"), "utf8");
}

describe("DEFAULT_CARD_TEMPLATE", () => {
  it("passes every template schema", () => {
    expect(brandSchema.safeParse(DEFAULT_CARD_TEMPLATE.brand).success).toBe(true);
    expect(fieldsSchema.safeParse(DEFAULT_CARD_TEMPLATE.fields).success).toBe(true);
    expect(walletSchema.safeParse(DEFAULT_CARD_TEMPLATE.wallet).success).toBe(true);
    expect(qrSchema.safeParse(DEFAULT_CARD_TEMPLATE.qr).success).toBe(true);
  });

  it("uses the Cornelder colours", () => {
    expect(DEFAULT_CARD_TEMPLATE.brand.primaryColor).toBe("#2E2E6F");
    expect(DEFAULT_CARD_TEMPLATE.brand.accentColor).toBe("#FF9012");
  });

  it("requires the name and keeps the mobile phone behind its privacy flag", () => {
    const byKey = new Map(DEFAULT_CARD_TEMPLATE.fields.map((f) => [f.key, f]));
    expect(byKey.get("displayName")?.required).toBe(true);
    expect(byKey.get("mobilePhone")?.privacy).toBe("showMobilePhone");
  });
});

describe("card permissions", () => {
  it("are all in the permission catalogue", () => {
    for (const key of CARD_PERMISSION_KEYS) expect(PERMISSIONS).toHaveProperty(key);
  });

  it("let every employee see and edit their own card", () => {
    expect(EMPLOYEE_PERMISSIONS).toContain("cards:view_own");
    expect(EMPLOYEE_PERMISSIONS).toContain("cards:edit_own");
    expect(EMPLOYEE_PERMISSIONS).not.toContain("cards:issue");
  });

  it("let HR issue cards and Communications design templates", () => {
    expect(ROLES.hr_team.permissions).toContain("cards:issue");
    expect(ROLES.communications_team.permissions).toContain("cards:manage_templates");
    expect(ROLES.communications_team.permissions).toContain("cards:issue");
    expect(ROLES.department_manager.permissions).not.toContain("cards:issue");
  });

  it("let Communications see the scan counts, and not every employee", () => {
    expect(ROLES.communications_team.permissions).toContain("cards:view_analytics");
    expect(ROLES.hr_team.permissions).not.toContain("cards:view_analytics");
    expect(EMPLOYEE_PERMISSIONS).not.toContain("cards:view_analytics");
  });
});

describe("cdm_card_scans migration", () => {
  const dir = readdirSync(MIGRATIONS_DIR).find((name) =>
    name.endsWith("_cdm_card_scans"),
  );
  const sql = dir ? readFileSync(join(MIGRATIONS_DIR, dir, "migration.sql"), "utf8") : "";

  it("indexes scans by date, for the purge", () => {
    expect(sql).toContain(
      'CREATE INDEX "CardScan_createdAt_idx" ON "CardScan"("createdAt")',
    );
  });

  it("grants the scan counts to Communications on existing databases", () => {
    expect(sql).toMatch(/'cards:view_analytics'[\s\S]*'communications_team'/);
  });
});

describe("card settings", () => {
  it("start switched off until the roll-out", () => {
    expect(BOOLEAN_SETTINGS["cards.enabled"]).toBe(false);
    expect(BOOLEAN_SETTINGS["cards.scanAnalytics"]).toBe(false);
  });
});

describe("cdm_cards migration", () => {
  const sql = cardsMigrationSql();

  it("inserts every card permission", () => {
    for (const key of CARD_PERMISSION_KEYS) expect(sql).toContain(`'${key}'`);
  });

  it("keeps a card (and its slug) when the holder's account is deleted", () => {
    expect(sql).toMatch(/"BusinessCard_userId_fkey"[^;]*ON DELETE SET NULL/);
  });

  it("stores no Apple pass token; it is derived from the serial", () => {
    expect(sql).not.toContain("appleAuthToken");
  });

  it("seeds the default template exactly as declared in code", () => {
    for (const part of ["brand", "fields", "wallet", "qr"] as const) {
      const json = JSON.stringify(DEFAULT_CARD_TEMPLATE[part]).replaceAll("'", "''");
      expect(sql).toContain(`'${json}'::jsonb`);
    }
  });
});
