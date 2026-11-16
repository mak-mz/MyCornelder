import { describe, expect, it } from "vitest";
import { ideaFilterSchema, ideaReviewSchema, ideaSchema } from "./schemas";

const valid = {
  title: "Melhor sinalização",
  description: "Colocar sinais novos na zona de parqueamento dos camiões.",
  category: "SAFETY",
};

describe("ideaSchema", () => {
  it("accepts a named idea with attachments sent as JSON", () => {
    const parsed = ideaSchema.parse({ ...valid, attachmentIds: '["a1","a2"]' });
    expect(parsed.isAnonymous).toBe(false);
    expect(parsed.attachmentIds).toEqual(["a1", "a2"]);
  });

  it("reads the anonymous checkbox", () => {
    expect(ideaSchema.parse({ ...valid, isAnonymous: "on" }).isAnonymous).toBe(true);
  });

  it("rejects attachments on anonymous ideas (an upload records its uploader)", () => {
    const result = ideaSchema.safeParse({
      ...valid,
      isAnonymous: "on",
      attachmentIds: '["a1"]',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("anonymous_attachments");
  });

  it("rejects more than three attachments and too-short descriptions", () => {
    expect(
      ideaSchema.safeParse({ ...valid, attachmentIds: '["a","b","c","d"]' }).success,
    ).toBe(false);
    expect(ideaSchema.safeParse({ ...valid, description: "curta" }).success).toBe(false);
  });

  it("rejects an unknown category", () => {
    expect(ideaSchema.safeParse({ ...valid, category: "PARTY" }).success).toBe(false);
  });
});

describe("ideaReviewSchema", () => {
  it("turns an empty response into null", () => {
    const parsed = ideaReviewSchema.parse({
      ideaId: "i1",
      status: "APPROVED",
      response: "",
    });
    expect(parsed.response).toBeNull();
  });

  it("rejects an unknown status", () => {
    expect(ideaReviewSchema.safeParse({ ideaId: "i1", status: "DONE" }).success).toBe(
      false,
    );
  });
});

describe("ideaFilterSchema", () => {
  it("falls back to the public view for unknown values", () => {
    expect(ideaFilterSchema.parse({ view: "everything" }).view).toBe("public");
    expect(ideaFilterSchema.parse({ status: "nope" }).status).toBeUndefined();
  });
});
