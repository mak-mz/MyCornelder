"use client";

import {
  Globe,
  HelpCircle,
  Lock,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pin,
} from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";
import {
  deletePostAction,
  editPostAction,
  setPinnedAction,
} from "@/modules/pulse/actions";
import { POST_BODY_MAX } from "@/modules/pulse/constants";
import type { PostView } from "@/modules/pulse/feed";
import { toEditorText } from "@/modules/pulse/mentions";
import { CommentForm, CommentThread } from "./comment-thread";
import { MentionTextarea } from "./mention-textarea";
import { PhotoViewer } from "./photo-viewer";
import { PostBody } from "./post-body";
import { RecognitionBlock } from "./recognition-block";
import { ReactionBar } from "./reaction-bar";
import { ReportDialog } from "./report-dialog";

const TIME_ZONE = "Africa/Maputo";

export interface Viewer {
  userId: string;
  displayName: string;
  photoUrl: string | null;
  canPost: boolean;
  /**
   * The server's render time, so relative times ("há 5 minutos") render the
   * same on the server and in the browser (no hydration mismatch).
   */
  now: Date;
}

function MediaGallery({ media }: { media: PostView["media"] }) {
  const t = useTranslations("pulse.post");
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  if (media.length === 0) return null;
  const single = media.length === 1;
  const photos = media.filter((item) => item.kind !== "video");
  return (
    <div
      className={cn("grid gap-1 overflow-hidden rounded-md", single ? "" : "grid-cols-2")}
    >
      {media.map((item, index) =>
        item.kind === "video" ? (
          <video
            key={item.id}
            src={mediaUrl(item.id)}
            controls
            preload="none"
            playsInline
            className={cn(
              "w-full bg-black",
              single ? "max-h-[28rem]" : "aspect-square object-cover",
            )}
          />
        ) : (
          <button
            key={item.id}
            type="button"
            onClick={() => setOpenIndex(photos.indexOf(item))}
            aria-label={t("openPhoto", {
              current: photos.indexOf(item) + 1,
              total: photos.length,
            })}
            className={cn(
              "bg-surface-muted block cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2",
              !single && media.length === 3 && index === 0 ? "row-span-2" : "",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
            <img
              src={mediaUrl(item.id)}
              alt=""
              loading="lazy"
              decoding="async"
              width={item.width ?? undefined}
              height={item.height ?? undefined}
              className={cn(
                "w-full object-cover",
                single ? "max-h-[28rem]" : "aspect-square h-full",
              )}
            />
          </button>
        ),
      )}
      {photos.length > 0 ? (
        <PhotoViewer
          photos={photos}
          index={openIndex}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      ) : null}
    </div>
  );
}

interface PostCardProps {
  post: PostView;
  viewer: Viewer;
  /** On the post page every comment is shown, otherwise a short preview. */
  full?: boolean;
}

export function PostCard({ post, viewer, full = false }: PostCardProps) {
  const t = useTranslations("pulse.post");
  const format = useFormatter();
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editBody, setEditBody] = useState(post.body);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const editor = toEditorText(post.body, post.mentionNames);
  const href = `/pulse/posts/${post.id}`;
  const isAuthor = post.author.userId === viewer.userId;
  const hiddenComments = post.commentCount - countComments(post.comments);

  const run = (action: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error ?? "");
    });

  const save = () =>
    startTransition(async () => {
      const result = await editPostAction(post.id, editBody);
      if (result.ok) setEditing(false);
      else setError(result.error);
    });

  return (
    <article
      aria-labelledby={`post-${post.id}-author`}
      className={cn(
        "border-border bg-surface space-y-3 rounded-lg border p-4",
        post.kind === "ANNOUNCEMENT" ? "border-l-accent border-l-4" : "",
      )}
    >
      <header className="flex items-start gap-3">
        <Avatar name={post.author.displayName} src={post.author.photoUrl} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              id={`post-${post.id}-author`}
              href={`/directory/${post.author.userId}`}
              className="font-semibold hover:underline"
            >
              {post.author.displayName}
            </Link>
            {post.isPinned ? (
              <Badge variant="neutral" className="gap-1">
                <Pin className="size-3" aria-hidden="true" />
                {t("pinned")}
              </Badge>
            ) : null}
            {post.kind === "ANNOUNCEMENT" ? (
              <Badge variant="accent" className="gap-1">
                <Megaphone className="size-3" aria-hidden="true" />
                {t("kinds.ANNOUNCEMENT")}
              </Badge>
            ) : post.kind === "QUESTION" ? (
              <Badge variant="info" className="gap-1">
                <HelpCircle className="size-3" aria-hidden="true" />
                {t("kinds.QUESTION")}
              </Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground truncate text-xs">
            {[post.author.jobTitle, post.author.department].filter(Boolean).join(" · ")}
          </p>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 text-xs">
            <Link href={href} className="hover:underline">
              <time
                dateTime={post.createdAt.toISOString()}
                title={format.dateTime(post.createdAt, {
                  dateStyle: "long",
                  timeStyle: "short",
                  timeZone: TIME_ZONE,
                })}
              >
                {format.relativeTime(post.createdAt, viewer.now)}
              </time>
            </Link>
            {post.editedAt ? <span>· {t("edited")}</span> : null}
            <span aria-hidden="true">·</span>
            {post.group ? (
              <span className="inline-flex items-center gap-1">
                {post.group.isPrivate ? (
                  <Lock className="size-3" aria-hidden="true" />
                ) : (
                  <Globe className="size-3" aria-hidden="true" />
                )}
                {post.group.name}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Globe className="size-3" aria-hidden="true" />
                {t("everyone")}
              </span>
            )}
          </p>
        </div>
        <div
          className="relative"
          onBlur={(event) => {
            // Close when focus leaves the menu (click outside, Tab away).
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setMenuOpen(false);
          }}
        >
          <button
            type="button"
            className="text-muted-foreground hover:bg-surface-muted inline-flex size-8 items-center justify-center rounded-md"
            aria-label={t("menu")}
            aria-expanded={menuOpen}
            aria-controls={`post-${post.id}-menu`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>
          <div
            id={`post-${post.id}-menu`}
            hidden={!menuOpen}
            onClick={() => setMenuOpen(false)}
            className="border-border bg-surface absolute right-0 z-10 mt-1 flex w-44 flex-col rounded-md border py-1 text-sm shadow-md"
          >
            {post.canEdit ? (
              <button
                type="button"
                className="hover:bg-surface-muted px-3 py-2 text-left"
                onClick={() => setEditing(true)}
              >
                {t("edit")}
              </button>
            ) : null}
            {post.canPin ? (
              <button
                type="button"
                className="hover:bg-surface-muted px-3 py-2 text-left"
                onClick={() => run(() => setPinnedAction(post.id, !post.isPinned))}
              >
                {post.isPinned ? t("unpin") : t("pin")}
              </button>
            ) : null}
            {post.canDelete ? (
              <button
                type="button"
                className="hover:bg-surface-muted text-danger px-3 py-2 text-left"
                onClick={() => {
                  if (window.confirm(t("confirmDelete")))
                    run(() => deletePostAction(post.id));
                }}
              >
                {t("delete")}
              </button>
            ) : null}
            {!isAuthor ? (
              <button
                type="button"
                className="hover:bg-surface-muted px-3 py-2 text-left"
                onClick={() => setReporting(true)}
              >
                {t("report")}
              </button>
            ) : null}
            <Link href={href} className="hover:bg-surface-muted px-3 py-2">
              {t("open")}
            </Link>
          </div>
        </div>
      </header>

      {editing ? (
        <div className="space-y-2">
          <MentionTextarea
            name="body"
            label={t("editLabel")}
            maxLength={POST_BODY_MAX}
            rows={4}
            defaultText={editor.text}
            defaultPicks={editor.picks}
            onBodyChange={setEditBody}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="button" size="sm" disabled={pending} onClick={save}>
              {t("save")}
            </Button>
          </div>
        </div>
      ) : post.recognition ? (
        <RecognitionBlock recognition={post.recognition} />
      ) : post.body ? (
        <PostBody body={post.body} names={post.mentionNames} />
      ) : null}

      <MediaGallery media={post.media} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ReactionBar
          postId={post.id}
          counts={post.reactions}
          mine={post.myReaction}
          disabled={!viewer.canPost}
        />
        <Link
          href={href}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
        >
          <MessageCircle className="size-3.5" aria-hidden="true" />
          {t("comments", { count: post.commentCount })}
        </Link>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <div className="border-border space-y-3 border-t pt-3">
        {!full && hiddenComments > 0 ? (
          <Link
            href={href}
            className="text-muted-foreground text-xs font-medium hover:underline"
          >
            {t("allComments", { count: post.commentCount })}
          </Link>
        ) : null}
        <CommentThread
          postId={post.id}
          comments={post.comments}
          names={post.mentionNames}
          viewer={viewer}
          canComment={viewer.canPost}
        />
        {viewer.canPost ? <CommentForm postId={post.id} viewer={viewer} /> : null}
      </div>

      {reporting ? (
        <ReportDialog
          target={{ postId: post.id }}
          open={reporting}
          onClose={() => setReporting(false)}
        />
      ) : null}
    </article>
  );
}

function countComments(comments: PostView["comments"]): number {
  return comments.reduce((total, comment) => total + 1 + comment.replies.length, 0);
}
