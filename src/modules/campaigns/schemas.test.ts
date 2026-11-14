import { describe, expect, it } from "vitest";
import { campaignSchema } from "./schemas";

const base = {
  title: "Campanha de segurança",
  startsAt: "2026-11-20T08:00",
  frequency: "daily",
};

describe("campaignSchema", () => {
  it("accepts a minimal campaign and reads dates in Maputo time", () => {
    const result = campaignSchema.parse({ ...base, isActive: "on" });
    expect(result).toMatchObject({
      title: "Campanha de segurança",
      isActive: true,
      endsAt: null,
    });
    expect(result.startsAt.toISOString()).toBe("2026-11-20T06:00:00.000Z");
  });

  it("only allows internal paths and web links for the button", () => {
    const ok = (ctaUrl: string) =>
      campaignSchema.safeParse({ ...base, ctaLabel: "Saber mais", ctaUrl }).success;
    expect(ok("/news")).toBe(true);
    expect(ok("https://www.cornelder.co.mz")).toBe(true);
    expect(ok("javascript:alert(1)")).toBe(false);
    expect(ok("//evil.example")).toBe(false);
  });

  it("needs both a button label and a link, or neither", () => {
    expect(campaignSchema.safeParse({ ...base, ctaLabel: "Ver" }).success).toBe(false);
  });

  it("rejects an end before the start", () => {
    expect(
      campaignSchema.safeParse({ ...base, endsAt: "2026-11-19T08:00" }).success,
    ).toBe(false);
  });
});
