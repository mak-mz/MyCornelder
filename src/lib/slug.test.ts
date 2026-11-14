import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("strips diacritics and punctuation", () => {
    expect(slugify("Política de Segurança — v2 (2026)!")).toBe(
      "politica-de-seguranca-v2-2026",
    );
  });

  it("falls back when nothing usable remains", () => {
    expect(slugify("???")).toBe("item");
  });

  it("truncates long titles without a trailing hyphen", () => {
    const slug = slugify("a ".repeat(100));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("uniqueSlug", () => {
  it("returns the base slug when free", () => {
    expect(uniqueSlug("Notícias", new Set())).toBe("noticias");
  });

  it("appends the next free counter", () => {
    expect(uniqueSlug("Notícias", new Set(["noticias", "noticias-2"]))).toBe(
      "noticias-3",
    );
  });
});
