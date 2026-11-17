import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { profilePhotoUrl } from "@/lib/photos";
import { type Principal, can } from "@/modules/authorization/policy";
import { visiblePostWhere } from "./access";
import {
  FEED_COMMENT_PREVIEW,
  FEED_PAGE_SIZE,
  type PulseReactionKind,
} from "./constants";
import { displayNames } from "./guards";
import type { FeedFilter } from "./schemas";
import { getLocale } from "next-intl/server";
import {
  TARGET_LOCALE,
  englishFieldsFor,
  localizeExcept,
} from "@/modules/translations/service";

/** Read side of the feed. Every query starts from `visiblePostWhere`. */

const authorSelect = {
  id: true,
  profile: {
    select: {
      displayName: true,
      jobTitle: true,
      photoKey: true,
      department: { select: { name: true } },
    },
  },
} satisfies Prisma.UserSelect;

const liveComment = { deletedAt: null, hiddenAt: null } as const;

const commentSelect = {
  id: true,
  body: true,
  parentId: true,
  createdAt: true,
  editedAt: true,
  author: { select: authorSelect },
  mentions: { select: { userId: true } },
} satisfies Prisma.PulseCommentSelect;

const postSelect = {
  id: true,
  kind: true,
  body: true,
  isPinned: true,
  createdAt: true,
  editedAt: true,
  groupId: true,
  author: { select: authorSelect },
  group: { select: { slug: true, name: true, visibility: true } },
  media: {
    select: { asset: { select: { id: true, kind: true, width: true, height: true } } },
    orderBy: { sortOrder: "asc" },
  },
  mentions: { select: { userId: true } },
  recognition: {
    select: {
      id: true,
      kind: true,
      title: true,
      body: true,
      isHighlighted: true,
      category: { select: { id: true, name: true } },
      recipient: { select: authorSelect },
    },
  },
  _count: { select: { comments: { where: liveComment } } },
} satisfies Prisma.PulsePostSelect;

type PostRow = Prisma.PulsePostGetPayload<{ select: typeof postSelect }>;
type CommentRow = Prisma.PulseCommentGetPayload<{ select: typeof commentSelect }>;
type AuthorRow = Prisma.UserGetPayload<{ select: typeof authorSelect }>;

export interface AuthorView {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  department: string | null;
  photoUrl: string | null;
}

export interface CommentView {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: Date;
  editedAt: Date | null;
  author: AuthorView;
  canEdit: boolean;
  canDelete: boolean;
  replies: CommentView[];
}

export interface RecognitionView {
  kind: string;
  title: string;
  body: string | null;
  category: string | null;
  isHighlighted: boolean;
  recipient: AuthorView | null;
}

export interface PostView {
  id: string;
  kind: PostRow["kind"];
  body: string;
  isPinned: boolean;
  createdAt: Date;
  editedAt: Date | null;
  author: AuthorView;
  group: { slug: string; name: string; isPrivate: boolean } | null;
  media: { id: string; kind: string; width: number | null; height: number | null }[];
  /** The recognition card, for posts of kind RECOGNITION. */
  recognition: RecognitionView | null;
  reactions: Partial<Record<PulseReactionKind, number>>;
  reactionTotal: number;
  myReaction: PulseReactionKind | null;
  commentCount: number;
  comments: CommentView[];
  /** Real names of everyone mentioned in the post and its comments. */
  mentionNames: Record<string, string>;
  canEdit: boolean;
  canDelete: boolean;
  canPin: boolean;
}

function toAuthor(row: AuthorRow): AuthorView {
  return {
    userId: row.id,
    displayName: row.profile?.displayName ?? "—",
    jobTitle: row.profile?.jobTitle ?? null,
    department: row.profile?.department?.name ?? null,
    photoUrl: profilePhotoUrl(row.id, row.profile?.photoKey),
  };
}

interface ViewerContext {
  principal: Principal;
  /** Groups where the viewer is an active administrator. */
  adminGroupIds: ReadonlySet<string>;
}

async function viewerContext(principal: Principal): Promise<ViewerContext> {
  const rows = await db.pulseGroupMember.findMany({
    where: { userId: principal.userId, status: "ACTIVE", role: "ADMIN" },
    select: { groupId: true },
  });
  return { principal, adminGroupIds: new Set(rows.map((row) => row.groupId)) };
}

function moderates(viewer: ViewerContext, groupId: string | null): boolean {
  if (can(viewer.principal, "pulse:moderate")) return true;
  return groupId !== null && viewer.adminGroupIds.has(groupId);
}

/** Nests replies under their top-level comment, oldest first. */
function toCommentTree(
  rows: CommentRow[],
  viewer: ViewerContext,
  groupId: string | null,
): CommentView[] {
  const views = rows.map<CommentView>((row) => ({
    id: row.id,
    body: row.body,
    parentId: row.parentId,
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    author: toAuthor(row.author),
    canEdit: row.author.id === viewer.principal.userId,
    canDelete: row.author.id === viewer.principal.userId || moderates(viewer, groupId),
    replies: [],
  }));
  const byId = new Map(views.map((view) => [view.id, view]));
  const roots: CommentView[] = [];
  for (const view of views) {
    const parent = view.parentId ? byId.get(view.parentId) : undefined;
    if (parent) parent.replies.push(view);
    else if (!view.parentId) roots.push(view);
  }
  return roots;
}

function translated(
  english: Map<string, Record<string, string>>,
  id: string | undefined,
  field: string,
) {
  const value = id ? english.get(id)?.[field] : undefined;
  return value?.trim() ? value : undefined;
}

/**
 * In English, posts, comments, community names and recognition cards are
 * shown translated where a translation exists. A person's own posts and
 * comments stay in their own words (they also edit them from here).
 */
async function inReaderLanguage(
  rows: PostRow[],
  commentsByPost: Map<string, CommentRow[]>,
  viewerId: string,
): Promise<{ rows: PostRow[]; commentsByPost: Map<string, CommentRow[]> }> {
  if (rows.length === 0 || (await getLocale()) !== TARGET_LOCALE) {
    return { rows, commentsByPost };
  }
  const isOwn = (row: { author: { id: string } }) => row.author.id === viewerId;
  const [posts, comments, groups, recognitions, categories] = await Promise.all([
    localizeExcept("pulsePost", rows, isOwn),
    localizeExcept("pulseComment", [...commentsByPost.values()].flat(), isOwn),
    englishFieldsFor(
      "pulseGroup",
      rows.map((row) => row.groupId ?? ""),
    ),
    englishFieldsFor(
      "recognition",
      rows.map((row) => row.recognition?.id ?? ""),
    ),
    englishFieldsFor(
      "recognitionCategory",
      rows.map((row) => row.recognition?.category?.id ?? ""),
    ),
  ]);
  const commentById = new Map(comments.map((comment) => [comment.id, comment]));
  const localizedRows = posts.map((row) => {
    const recognition = row.recognition;
    return {
      ...row,
      group: row.group
        ? {
            ...row.group,
            name: translated(groups, row.groupId ?? undefined, "name") ?? row.group.name,
          }
        : null,
      recognition: recognition
        ? {
            ...recognition,
            title: translated(recognitions, recognition.id, "title") ?? recognition.title,
            body: translated(recognitions, recognition.id, "body") ?? recognition.body,
            category: recognition.category
              ? {
                  ...recognition.category,
                  name:
                    translated(categories, recognition.category.id, "name") ??
                    recognition.category.name,
                }
              : null,
          }
        : null,
    };
  });
  const localizedComments = new Map(
    [...commentsByPost].map(([postId, list]) => [
      postId,
      list.map((comment) => commentById.get(comment.id) ?? comment),
    ]),
  );
  return { rows: localizedRows, commentsByPost: localizedComments };
}

async function decorate(
  sourceRows: PostRow[],
  viewer: ViewerContext,
  sourceComments: Map<string, CommentRow[]>,
): Promise<PostView[]> {
  if (sourceRows.length === 0) return [];
  const { rows, commentsByPost } = await inReaderLanguage(
    sourceRows,
    sourceComments,
    viewer.principal.userId,
  );
  const ids = rows.map((row) => row.id);
  const [counts, mine] = await Promise.all([
    db.pulseReaction.groupBy({
      by: ["postId", "kind"],
      where: { postId: { in: ids } },
      _count: { _all: true },
    }),
    db.pulseReaction.findMany({
      where: { postId: { in: ids }, userId: viewer.principal.userId },
      select: { postId: true, kind: true },
    }),
  ]);
  const mentionIds = new Set<string>();
  for (const row of rows) for (const m of row.mentions) mentionIds.add(m.userId);
  for (const list of commentsByPost.values())
    for (const comment of list)
      for (const m of comment.mentions) mentionIds.add(m.userId);
  const names = await displayNames([...mentionIds]);
  const myByPost = new Map(
    mine.map((row) => [row.postId, row.kind as PulseReactionKind]),
  );
  const canAnnounce = can(viewer.principal, "pulse:announce");

  return rows.map((row) => {
    const reactions: Partial<Record<PulseReactionKind, number>> = {};
    let reactionTotal = 0;
    for (const count of counts) {
      if (count.postId !== row.id) continue;
      reactions[count.kind as PulseReactionKind] = count._count._all;
      reactionTotal += count._count._all;
    }
    const isAuthor = row.author.id === viewer.principal.userId;
    return {
      id: row.id,
      kind: row.kind,
      body: row.body,
      isPinned: row.isPinned,
      createdAt: row.createdAt,
      editedAt: row.editedAt,
      author: toAuthor(row.author),
      group: row.group
        ? {
            slug: row.group.slug,
            name: row.group.name,
            isPrivate: row.group.visibility === "PRIVATE",
          }
        : null,
      media: row.media.map((item) => item.asset),
      recognition: row.recognition
        ? {
            kind: row.recognition.kind,
            title: row.recognition.title,
            body: row.recognition.body,
            category: row.recognition.category?.name ?? null,
            isHighlighted: row.recognition.isHighlighted,
            recipient: row.recognition.recipient
              ? toAuthor(row.recognition.recipient)
              : null,
          }
        : null,
      reactions,
      reactionTotal,
      myReaction: myByPost.get(row.id) ?? null,
      commentCount: row._count.comments,
      comments: toCommentTree(commentsByPost.get(row.id) ?? [], viewer, row.groupId),
      mentionNames: Object.fromEntries(names),
      canEdit: isAuthor && row.kind !== "RECOGNITION",
      canDelete: isAuthor || moderates(viewer, row.groupId),
      canPin:
        canAnnounce || (row.groupId !== null && viewer.adminGroupIds.has(row.groupId)),
    };
  });
}

/**
 * Latest top-level comments of each post (with their replies), for the feed.
 * Three queries for the whole page, whatever its size: the newest
 * FEED_COMMENT_PREVIEW top-level comments per post are picked in one
 * window-function query instead of one query per post.
 */
async function previewComments(postIds: string[]): Promise<Map<string, CommentRow[]>> {
  if (postIds.length === 0) return new Map();
  const picked = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM (
      SELECT "id", ROW_NUMBER() OVER (PARTITION BY "postId" ORDER BY "createdAt" DESC) AS rank
      FROM "PulseComment"
      WHERE "postId" = ANY(${postIds}) AND "parentId" IS NULL
        AND "deletedAt" IS NULL AND "hiddenAt" IS NULL
    ) AS latest
    WHERE rank <= ${FEED_COMMENT_PREVIEW}`;
  const rootIds = picked.map((row) => row.id);
  if (rootIds.length === 0) return new Map(postIds.map((postId) => [postId, []]));
  const [roots, replies] = await Promise.all([
    db.pulseComment.findMany({
      where: { id: { in: rootIds } },
      select: { ...commentSelect, postId: true },
      orderBy: { createdAt: "asc" },
    }),
    db.pulseComment.findMany({
      where: { parentId: { in: rootIds }, ...liveComment },
      select: commentSelect,
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return new Map(
    postIds.map((postId) => {
      const own = roots.filter((row) => row.postId === postId);
      const ownIds = new Set(own.map((row) => row.id));
      return [
        postId,
        [...own, ...replies.filter((r) => r.parentId && ownIds.has(r.parentId))],
      ];
    }),
  );
}

export interface FeedPage {
  pinned: PostView[];
  posts: PostView[];
  /** Cursor for the next (older) page, or null at the end. */
  nextBefore: string | null;
}

function filterWhere(filter: FeedFilter): Prisma.PulsePostWhereInput[] {
  const clauses: Prisma.PulsePostWhereInput[] = [];
  if (filter.kind) clauses.push({ kind: filter.kind });
  if (filter.authorId) clauses.push({ authorId: filter.authorId });
  if (filter.q) {
    clauses.push({
      OR: [
        { body: { contains: filter.q, mode: "insensitive" } },
        {
          author: {
            profile: { displayName: { contains: filter.q, mode: "insensitive" } },
          },
        },
      ],
    });
  }
  return clauses;
}

/**
 * The feed, newest first, `FEED_PAGE_SIZE` at a time (keyset pagination).
 * Without a community filter it is personalised: company-wide posts plus the
 * communities the viewer belongs to. Pinned posts lead the first page.
 */
export async function listFeed(
  principal: Principal,
  filter: FeedFilter,
  scope: { groupId?: string } = {},
): Promise<FeedPage> {
  const viewer = await viewerContext(principal);
  const groupId = scope.groupId ?? filter.groupId;
  const audience: Prisma.PulsePostWhereInput = groupId
    ? { groupId }
    : {
        OR: [
          { groupId: null },
          {
            group: {
              members: { some: { userId: principal.userId, status: "ACTIVE" } },
            },
          },
        ],
      };
  const filters = filterWhere(filter);
  const isPlainFirstPage = !filter.before && filters.length === 0;
  const base: Prisma.PulsePostWhereInput[] = [visiblePostWhere(principal), audience];

  let cursor: Prisma.PulsePostWhereInput | null = null;
  if (filter.before) {
    const anchor = await db.pulsePost.findUnique({
      where: { id: filter.before },
      select: { id: true, createdAt: true },
    });
    if (anchor) {
      cursor = {
        OR: [
          { createdAt: { lt: anchor.createdAt } },
          { createdAt: anchor.createdAt, id: { lt: anchor.id } },
        ],
      };
    }
  }

  const [pinnedRows, rows] = await Promise.all([
    isPlainFirstPage
      ? db.pulsePost.findMany({
          where: { AND: [...base, { isPinned: true }] },
          select: postSelect,
          orderBy: { pinnedAt: "desc" },
          take: 3,
        })
      : Promise.resolve([]),
    db.pulsePost.findMany({
      where: {
        AND: [
          ...base,
          ...filters,
          ...(cursor ? [cursor] : []),
          // Unfiltered, pinned posts lead page one and are not repeated later.
          ...(filters.length === 0 ? [{ isPinned: false }] : []),
        ],
      },
      select: postSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: FEED_PAGE_SIZE + 1,
    }),
  ]);
  const page = rows.slice(0, FEED_PAGE_SIZE);
  const all = [...pinnedRows, ...page];
  const comments = await previewComments(all.map((row) => row.id));
  const views = await decorate(all, viewer, comments);
  return {
    pinned: views.slice(0, pinnedRows.length),
    posts: views.slice(pinnedRows.length),
    nextBefore: rows.length > FEED_PAGE_SIZE ? (page.at(-1)?.id ?? null) : null,
  };
}

/** One post with its full comment thread, or null when not visible. */
export async function getPost(
  principal: Principal,
  postId: string,
): Promise<PostView | null> {
  const row = await db.pulsePost.findFirst({
    where: { id: postId, ...visiblePostWhere(principal) },
    select: postSelect,
  });
  if (!row) return null;
  const [viewer, comments] = await Promise.all([
    viewerContext(principal),
    db.pulseComment.findMany({
      where: { postId, ...liveComment },
      select: commentSelect,
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const [view] = await decorate([row], viewer, new Map([[postId, comments]]));
  return view;
}

/** Communities the viewer can post in (for the composer's audience picker). */
export async function listPostableGroups(
  principal: Principal,
): Promise<{ id: string; name: string; isAdmin: boolean }[]> {
  const memberships = await db.pulseGroupMember.findMany({
    where: { userId: principal.userId, status: "ACTIVE", group: { archivedAt: null } },
    select: { role: true, group: { select: { id: true, name: true } } },
    orderBy: { group: { name: "asc" } },
  });
  return memberships.map((row) => ({
    id: row.group.id,
    name: row.group.name,
    isAdmin: row.role === "ADMIN",
  }));
}
