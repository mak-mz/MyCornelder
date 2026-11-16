import { describe, expect, it } from "vitest";
import { MAX_POST_MEDIA, POST_BODY_MAX, isRewardablePost } from "./constants";
import {
  commentSchema,
  feedFilterSchema,
  postSchema,
  reactionSchema,
  reportSchema,
} from "./schemas";

const MEDIA = "cmmedia0000000001";

describe("postSchema", () => {
  it("accepts text, normalises line endings and trims", () => {
    const parsed = postSchema.parse({ body: "  Olá\r\nequipa  " });
    expect(parsed).toEqual({
      body: "Olá\nequipa",
      kind: "POST",
      groupId: null,
      mediaIds: [],
    });
  });

  it("accepts a photo without text", () => {
    expect(postSchema.safeParse({ body: "", mediaIds: MEDIA }).success).toBe(true);
  });

  it("rejects an empty post", () => {
    expect(postSchema.safeParse({ body: "   " }).success).toBe(false);
  });

  it("requires text for announcements and questions", () => {
    expect(
      postSchema.safeParse({ body: "", kind: "QUESTION", mediaIds: [MEDIA] }).success,
    ).toBe(false);
  });

  it("rejects too much text, too many or duplicate media and bad ids", () => {
    expect(postSchema.safeParse({ body: "x".repeat(POST_BODY_MAX + 1) }).success).toBe(
      false,
    );
    const many = Array.from(
      { length: MAX_POST_MEDIA + 1 },
      (_, i) => `cmmedia00000000${i}0`,
    );
    expect(postSchema.safeParse({ body: "x", mediaIds: many }).success).toBe(false);
    expect(postSchema.safeParse({ body: "x", mediaIds: [MEDIA, MEDIA] }).success).toBe(
      false,
    );
    expect(postSchema.safeParse({ body: "x", groupId: "'; DROP" }).success).toBe(false);
  });

  it("does not let the client publish a recognition card directly", () => {
    expect(postSchema.safeParse({ body: "Parabéns", kind: "RECOGNITION" }).success).toBe(
      false,
    );
  });
});

describe("isRewardablePost", () => {
  it("rewards substantive text or a photo, not one-word posts", () => {
    expect(isRewardablePost("ok", 0)).toBe(false);
    expect(isRewardablePost("Boa semana a todas as equipas do porto!", 0)).toBe(true);
    expect(isRewardablePost("", 1)).toBe(true);
  });

  it("does not count mention tokens as content", () => {
    const onlyMentions =
      "@[Ana Silva](cmanaaaaaaaaaaa1) @[Rui Mondlane](cmruiiiiiiiiiii2)";
    expect(isRewardablePost(onlyMentions, 0)).toBe(false);
  });
});

describe("commentSchema", () => {
  it("requires text and accepts an optional parent", () => {
    expect(commentSchema.safeParse({ postId: MEDIA, body: " " }).success).toBe(false);
    expect(
      commentSchema.parse({ postId: MEDIA, body: "Boa!", parentId: "" }).parentId,
    ).toBe(null);
  });
});

describe("reactionSchema", () => {
  it("accepts known reactions and 'none' only", () => {
    expect(reactionSchema.safeParse({ postId: MEDIA, kind: "celebrate" }).success).toBe(
      true,
    );
    expect(reactionSchema.safeParse({ postId: MEDIA, kind: "none" }).success).toBe(true);
    expect(reactionSchema.safeParse({ postId: MEDIA, kind: "angry" }).success).toBe(
      false,
    );
  });
});

describe("reportSchema", () => {
  it("needs exactly one target", () => {
    expect(reportSchema.safeParse({ reason: "spam" }).success).toBe(false);
    expect(
      reportSchema.safeParse({ postId: MEDIA, commentId: MEDIA, reason: "spam" }).success,
    ).toBe(false);
    expect(reportSchema.safeParse({ commentId: MEDIA, reason: "spam" }).success).toBe(
      true,
    );
  });
});

describe("feedFilterSchema", () => {
  it("drops invalid filters instead of failing", () => {
    expect(
      feedFilterSchema.parse({
        kind: "NOPE",
        groupId: "x y",
        q: "  porto  ",
        before: "!",
      }),
    ).toEqual({ q: "porto", kind: undefined, groupId: undefined, before: undefined });
  });
});
