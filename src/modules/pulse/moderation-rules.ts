/**
 * Pure helpers for the CdM Pulse moderation queue (no database access, so
 * they are unit-tested directly). Reports are grouped by the content they
 * point at: moderators decide once per post or comment, not once per report.
 */

export interface ReportRow {
  postId: string | null;
  commentId: string | null;
  reason: string;
  createdAt: Date;
}

export type ModerationTarget =
  { kind: "post"; id: string } | { kind: "comment"; id: string };

export interface ReportGroup {
  target: ModerationTarget;
  count: number;
  /** How many reports gave each reason. */
  reasons: Record<string, number>;
  firstAt: Date;
  lastAt: Date;
}

export function targetOf(
  row: Pick<ReportRow, "postId" | "commentId">,
): ModerationTarget | null {
  if (row.commentId) return { kind: "comment", id: row.commentId };
  if (row.postId) return { kind: "post", id: row.postId };
  return null;
}

export function targetKey(target: ModerationTarget): string {
  return `${target.kind}:${target.id}`;
}

/** Most-reported first; among equals, the most recently reported first. */
export function groupReports(rows: readonly ReportRow[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup>();
  for (const row of rows) {
    const target = targetOf(row);
    if (!target) continue;
    const key = targetKey(target);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        target,
        count: 1,
        reasons: { [row.reason]: 1 },
        firstAt: row.createdAt,
        lastAt: row.createdAt,
      });
      continue;
    }
    groups.set(key, {
      ...current,
      count: current.count + 1,
      reasons: {
        ...current.reasons,
        [row.reason]: (current.reasons[row.reason] ?? 0) + 1,
      },
      firstAt: row.createdAt < current.firstAt ? row.createdAt : current.firstAt,
      lastAt: row.createdAt > current.lastAt ? row.createdAt : current.lastAt,
    });
  }
  return [...groups.values()].sort(
    (a, b) => b.count - a.count || b.lastAt.getTime() - a.lastAt.getTime(),
  );
}

/** Where a moderation target lives in the `where` of a PulseReport query. */
export function reportWhereFor(target: ModerationTarget): {
  postId?: string;
  commentId?: string;
} {
  return target.kind === "post" ? { postId: target.id } : { commentId: target.id };
}
