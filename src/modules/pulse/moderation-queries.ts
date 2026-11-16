import "server-only";
import { db } from "@/lib/db";
import { displayNames } from "./guards";
import { extractMentionIds, plainText } from "./mentions";
import {
  type ModerationTarget,
  type ReportGroup,
  groupReports,
  targetKey,
} from "./moderation-rules";

const QUEUE_LIMIT = 50;
const HIDDEN_LIMIT = 30;

export interface ModerationItem {
  target: ModerationTarget;
  /** The post that holds the content (itself, for a post). */
  postId: string;
  text: string;
  authorId: string;
  authorName: string;
  community: string | null;
  createdAt: Date;
  hiddenAt: Date | null;
}

export interface QueueEntry extends ModerationItem {
  reports: ReportGroup;
}

interface RawItem {
  target: ModerationTarget;
  postId: string;
  body: string;
  authorId: string;
  community: string | null;
  createdAt: Date;
  hiddenAt: Date | null;
}

/** Turns stored bodies into readable excerpts with real names. */
async function present(items: RawItem[]): Promise<ModerationItem[]> {
  const ids = new Set<string>();
  for (const item of items) {
    ids.add(item.authorId);
    for (const id of extractMentionIds(item.body)) ids.add(id);
  }
  const names = await displayNames([...ids]);
  return items.map((item) => ({
    target: item.target,
    postId: item.postId,
    // The whole text: hidden content cannot be opened, so this is the record.
    text: plainText(item.body, names),
    authorId: item.authorId,
    authorName: names.get(item.authorId) ?? "—",
    community: item.community,
    createdAt: item.createdAt,
    hiddenAt: item.hiddenAt,
  }));
}

async function loadItems(
  postIds: string[],
  commentIds: string[],
  extra: { hiddenOnly?: boolean } = {},
): Promise<RawItem[]> {
  const hidden = extra.hiddenOnly ? { hiddenAt: { not: null } } : {};
  const [posts, comments] = await Promise.all([
    db.pulsePost.findMany({
      where: { id: { in: postIds }, deletedAt: null, ...hidden },
      select: {
        id: true,
        body: true,
        authorId: true,
        createdAt: true,
        hiddenAt: true,
        group: { select: { name: true } },
      },
    }),
    db.pulseComment.findMany({
      where: { id: { in: commentIds }, deletedAt: null, ...hidden },
      select: {
        id: true,
        postId: true,
        body: true,
        authorId: true,
        createdAt: true,
        hiddenAt: true,
        post: { select: { group: { select: { name: true } } } },
      },
    }),
  ]);
  return [
    ...posts.map<RawItem>((post) => ({
      target: { kind: "post", id: post.id },
      postId: post.id,
      body: post.body,
      authorId: post.authorId,
      community: post.group?.name ?? null,
      createdAt: post.createdAt,
      hiddenAt: post.hiddenAt,
    })),
    ...comments.map<RawItem>((comment) => ({
      target: { kind: "comment", id: comment.id },
      postId: comment.postId,
      body: comment.body,
      authorId: comment.authorId,
      community: comment.post.group?.name ?? null,
      createdAt: comment.createdAt,
      hiddenAt: comment.hiddenAt,
    })),
  ];
}

/** Open reports, one entry per reported post or comment, most reported first. */
export async function listReportQueue(): Promise<QueueEntry[]> {
  const rows = await db.pulseReport.findMany({
    where: { status: "OPEN" },
    select: { postId: true, commentId: true, reason: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
  const groups = groupReports(rows).slice(0, QUEUE_LIMIT);
  const items = await present(
    await loadItems(
      groups.filter((g) => g.target.kind === "post").map((g) => g.target.id),
      groups.filter((g) => g.target.kind === "comment").map((g) => g.target.id),
    ),
  );
  const byKey = new Map(items.map((item) => [targetKey(item.target), item]));
  return groups.flatMap((group) => {
    const item = byKey.get(targetKey(group.target));
    return item ? [{ ...item, reports: group }] : [];
  });
}

/** How many posts and comments are waiting for a decision (badges). */
export async function countOpenReportTargets(): Promise<number> {
  const rows = await db.pulseReport.findMany({
    where: { status: "OPEN" },
    select: { postId: true, commentId: true },
    distinct: ["postId", "commentId"],
  });
  return rows.length;
}

/** Recently hidden content, so a decision can be reviewed or undone. */
export async function listHiddenContent(): Promise<ModerationItem[]> {
  const [posts, comments] = await Promise.all([
    db.pulsePost.findMany({
      where: { hiddenAt: { not: null }, deletedAt: null },
      select: { id: true },
      orderBy: { hiddenAt: "desc" },
      take: HIDDEN_LIMIT,
    }),
    db.pulseComment.findMany({
      where: { hiddenAt: { not: null }, deletedAt: null },
      select: { id: true },
      orderBy: { hiddenAt: "desc" },
      take: HIDDEN_LIMIT,
    }),
  ]);
  const items = await present(
    await loadItems(
      posts.map((row) => row.id),
      comments.map((row) => row.id),
      { hiddenOnly: true },
    ),
  );
  return items
    .sort((a, b) => (b.hiddenAt?.getTime() ?? 0) - (a.hiddenAt?.getTime() ?? 0))
    .slice(0, HIDDEN_LIMIT);
}
