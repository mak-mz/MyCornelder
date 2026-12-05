import { describe, expect, it } from "vitest";
import { cardSlug, isCardSlug, randomSlugSuffix, reissueSlug } from "./slug";

describe("cardSlug", () => {
  it("builds a readable slug from the display name", () => {
    expect(cardSlug("Ana Machava", new Set())).toBe("ana-machava");
  });

  it("strips Portuguese accents", () => {
    expect(cardSlug("João Simões Conceição", new Set())).toBe("joao-simoes-conceicao");
  });

  it("adds a number when the slug is taken", () => {
    expect(cardSlug("Ana Machava", new Set(["ana-machava"]))).toBe("ana-machava-2");
    expect(cardSlug("Ana Machava", new Set(["ana-machava", "ana-machava-2"]))).toBe(
      "ana-machava-3",
    );
  });

  it("falls back to a generic slug when the name has no usable letters", () => {
    expect(cardSlug("   ", new Set())).toBe("cartao");
    expect(cardSlug("—", new Set(["cartao"]))).toBe("cartao-2");
  });
});

describe("reissueSlug", () => {
  it("appends a random suffix so the old link cannot be guessed back", () => {
    expect(reissueSlug("Ana Machava", new Set(), () => "k3x9m2pq")).toBe(
      "ana-machava-k3x9m2pq",
    );
  });

  it("draws again when the suffixed slug is already taken", () => {
    const suffixes = ["aaaaaaaa", "bbbbbbbb"];
    const next = (): string => suffixes.shift() ?? "zzzzzzzz";
    expect(reissueSlug("Ana Machava", new Set(["ana-machava-aaaaaaaa"]), next)).toBe(
      "ana-machava-bbbbbbbb",
    );
  });

  it("refuses a weak suffix", () => {
    expect(() => reissueSlug("Ana", new Set(), () => "k3x9")).toThrow();
    expect(() => reissueSlug("Ana", new Set(), () => "AB-CD-EF-GH")).toThrow();
  });

  it("stays within the 80-character slug limit", () => {
    const slug = reissueSlug("a".repeat(120), new Set(), () => "k3x9m2pq");
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-k3x9m2pq")).toBe(true);
  });

  it("gives up after a bounded number of attempts", () => {
    expect(() =>
      reissueSlug("Ana", new Set(["ana-samesame"]), () => "samesame"),
    ).toThrow();
  });
});

describe("randomSlugSuffix", () => {
  it("returns 10 lower-case base32 characters (50 bits)", () => {
    const suffix = randomSlugSuffix();
    expect(suffix).toMatch(/^[a-z2-7]{10}$/);
    expect(randomSlugSuffix()).not.toBe(suffix);
  });
});

describe("isCardSlug", () => {
  it("accepts the slugs this module makes", () => {
    expect(isCardSlug("ana-machava")).toBe(true);
    expect(isCardSlug("ana-machava-2")).toBe(true);
    expect(isCardSlug(cardSlug("João Simões", new Set()))).toBe(true);
  });

  it("rejects anything else before it reaches the database", () => {
    for (const slug of [
      "",
      "Ana",
      "../x",
      "a b",
      "-a",
      "a-",
      "a".repeat(81),
      "ana%20m",
    ]) {
      expect(isCardSlug(slug)).toBe(false);
    }
  });
});
