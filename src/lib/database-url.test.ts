import { describe, expect, it } from "vitest";
import { resolveDatabaseUrls } from "./database-url";

const POOLED =
  "postgres://u:p@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true";
const DIRECT = "postgres://u:p@aws-0-eu-west-1.pooler.supabase.com:5432/postgres";

describe("resolveDatabaseUrls", () => {
  it("prefers the project's own variables", () => {
    expect(
      resolveDatabaseUrls({
        DATABASE_URL: POOLED,
        DIRECT_URL: DIRECT,
        POSTGRES_PRISMA_URL: "postgres://other",
      }),
    ).toEqual({ pooled: POOLED, direct: DIRECT });
  });

  it("falls back to the Vercel Supabase integration names", () => {
    expect(
      resolveDatabaseUrls({
        POSTGRES_PRISMA_URL: POOLED,
        POSTGRES_URL_NON_POOLING: DIRECT,
      }),
    ).toEqual({ pooled: POOLED, direct: DIRECT });
  });

  it("asks node-postgres for libpq TLS semantics when sslmode=require", () => {
    const { pooled } = resolveDatabaseUrls({ DATABASE_URL: `${POOLED}&sslmode=require` });
    expect(new URL(pooled ?? "").searchParams.get("uselibpqcompat")).toBe("true");
  });

  it("leaves the migration URL untouched and reports what is missing", () => {
    expect(resolveDatabaseUrls({})).toEqual({ pooled: undefined, direct: undefined });
    expect(
      resolveDatabaseUrls({ POSTGRES_URL_NON_POOLING: `${DIRECT}?sslmode=require` })
        .direct,
    ).toBe(`${DIRECT}?sslmode=require`);
  });
});
