import { describe, expect, it } from "vitest";
import { needsTranslation, overlayFields, pickSourceFields, sourceHash } from "./fields";

describe("content translation helpers", () => {
  it("picks only the translatable, non-empty text fields of a record", () => {
    expect(
      pickSourceFields("article", {
        id: "a1",
        title: "Bem-vindos",
        summary: "  ",
        body: "## Olá",
        slug: "bem-vindos",
      }),
    ).toEqual({ title: "Bem-vindos", body: "## Olá" });
  });

  it("fingerprints the Portuguese text independently of key order", () => {
    expect(sourceHash({ title: "A", body: "B" })).toBe(
      sourceHash({ body: "B", title: "A" }),
    );
    expect(sourceHash({ title: "A" })).not.toBe(sourceHash({ title: "B" }));
  });

  it("translates when there is none, or the Portuguese changed and nobody edited the English", () => {
    expect(needsTranslation(null, "h1")).toBe(true);
    expect(needsTranslation({ sourceHash: "h1", isEdited: false }, "h1")).toBe(false);
    expect(needsTranslation({ sourceHash: "h0", isEdited: false }, "h1")).toBe(true);
    expect(needsTranslation({ sourceHash: "h0", isEdited: true }, "h1")).toBe(false);
  });

  it("overlays English fields on a copy and keeps Portuguese where English is missing", () => {
    const row = {
      id: "e1",
      title: "Jantar",
      description: "No clube",
      locationText: "Beira",
    };
    const result = overlayFields("event", row, { title: "Dinner", description: "" });
    expect(result).toEqual({
      id: "e1",
      title: "Dinner",
      description: "No clube",
      locationText: "Beira",
    });
    expect(row.title).toBe("Jantar");
  });
});
