import { describe, expect, it } from "vitest";
import { articleSchema } from "./schemas";

const minimalForm = {
  title: "Bem-vindos ao MyCornelder",
  summary: "A nova intranet está disponível para todos os colaboradores.",
  body: "## Olá\n\nConteúdo de teste com mais de dez caracteres.",
  categoryId: "",
  departmentId: "",
  urgency: "NORMAL",
  tags: "",
  audienceMode: "all",
};

describe("articleSchema", () => {
  it("accepts a minimal form submission without optional fields", () => {
    const result = articleSchema.safeParse(minimalForm);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.scheduledFor).toBeNull();
      expect(result.data.categoryId).toBeNull();
      expect(result.data.isFeatured).toBe(false);
      expect(result.data.audienceDepartmentIds).toEqual([]);
    }
  });

  it("normalises checkboxes, tags and a single audience value", () => {
    const result = articleSchema.safeParse({
      ...minimalForm,
      isPinned: "on",
      tags: "Porto, porto , Beira",
      audienceMode: "department",
      audienceDepartmentIds: "dep-1",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.isPinned).toBe(true);
      expect(result.data.tags).toEqual(["Porto", "porto", "Beira"]);
      expect(result.data.audienceDepartmentIds).toEqual(["dep-1"]);
    }
  });

  it("rejects unknown role keys in the audience", () => {
    const result = articleSchema.safeParse({
      ...minimalForm,
      audienceMode: "role",
      audienceRoleKeys: ["not_a_role"],
    });
    expect(result.success).toBe(false);
  });
});
