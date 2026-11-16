import { describe, expect, it } from "vitest";
import { groupReports, reportWhereFor, targetOf } from "./moderation-rules";

const at = (minute: number) => new Date(Date.UTC(2026, 10, 16, 10, minute));

describe("groupReports", () => {
  it("groups reports by the post or comment they point at and counts reasons", () => {
    const groups = groupReports([
      { postId: "p1", commentId: null, reason: "spam", createdAt: at(1) },
      { postId: "p1", commentId: null, reason: "spam", createdAt: at(5) },
      { postId: "p1", commentId: null, reason: "offensive", createdAt: at(3) },
      { postId: null, commentId: "c1", reason: "harassment", createdAt: at(9) },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      target: { kind: "post", id: "p1" },
      count: 3,
      reasons: { spam: 2, offensive: 1 },
      firstAt: at(1),
      lastAt: at(5),
    });
    expect(groups[1].target).toEqual({ kind: "comment", id: "c1" });
  });

  it("puts the most reported first and, among equals, the most recent", () => {
    const groups = groupReports([
      { postId: "old", commentId: null, reason: "spam", createdAt: at(1) },
      { postId: "new", commentId: null, reason: "spam", createdAt: at(8) },
    ]);
    expect(groups.map((g) => g.target.id)).toEqual(["new", "old"]);
  });

  it("ignores rows that point at nothing", () => {
    expect(
      groupReports([{ postId: null, commentId: null, reason: "x", createdAt: at(1) }]),
    ).toEqual([]);
  });
});

describe("targetOf / reportWhereFor", () => {
  it("prefers the comment when a report names one", () => {
    expect(targetOf({ postId: "p", commentId: "c" })).toEqual({
      kind: "comment",
      id: "c",
    });
  });

  it("builds the report filter for each kind", () => {
    expect(reportWhereFor({ kind: "post", id: "p" })).toEqual({ postId: "p" });
    expect(reportWhereFor({ kind: "comment", id: "c" })).toEqual({ commentId: "c" });
  });
});
