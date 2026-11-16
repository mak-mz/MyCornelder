"use client";

import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { startTransition, useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import {
  addCommentAction,
  deleteCommentAction,
  editCommentAction,
} from "@/modules/pulse/actions";
import { COMMENT_BODY_MAX } from "@/modules/pulse/constants";
import type { CommentView } from "@/modules/pulse/feed";
import { toEditorText } from "@/modules/pulse/mentions";
import { MentionTextarea } from "./mention-textarea";
import { PostBody } from "./post-body";
import { ReportDialog } from "./report-dialog";

const INITIAL: ActionResult<{ id: string }> = { ok: false, error: "" };

interface CommentFormProps {
  postId: string;
  parentId?: string;
  viewer: { displayName: string; photoUrl: string | null };
  autoFocus?: boolean;
  onDone?: () => void;
}

export function CommentForm({
  postId,
  parentId,
  viewer,
  autoFocus,
  onDone,
}: CommentFormProps) {
  const t = useTranslations("pulse.comments");
  const [resetKey, setResetKey] = useState(0);
  // Clear the field inside the submit handler (not in an effect) after success.
  const [state, formAction, pending] = useActionState(
    async (previous: ActionResult<{ id: string }>, formData: FormData) => {
      const result = await addCommentAction(previous, formData);
      if (result.ok) {
        setResetKey((key) => key + 1);
        onDone?.();
      }
      return result;
    },
    INITIAL,
  );

  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        // Not `action={...}`: React would reset the fields after every
        // submission, failed ones included, losing what was typed.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <Avatar name={viewer.displayName} src={viewer.photoUrl} size="sm" />
      <div className="min-w-0 flex-1 space-y-2">
        <input type="hidden" name="postId" value={postId} />
        {parentId ? <input type="hidden" name="parentId" value={parentId} /> : null}
        <MentionTextarea
          name="body"
          label={parentId ? t("replyLabel") : t("label")}
          placeholder={parentId ? t("replyPlaceholder") : t("placeholder")}
          maxLength={COMMENT_BODY_MAX}
          rows={1}
          autoFocus={autoFocus}
          key={resetKey}
        />
        <div className="flex items-center justify-end gap-2">
          {onDone && parentId ? (
            <Button type="button" variant="ghost" size="sm" onClick={onDone}>
              {t("cancel")}
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={pending}>
            {parentId ? t("reply") : t("send")}
          </Button>
        </div>
        {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      </div>
    </form>
  );
}

interface CommentItemProps {
  comment: CommentView;
  postId: string;
  rootId: string;
  names: Readonly<Record<string, string>>;
  viewer: CommentFormProps["viewer"] & { userId: string; now: Date };
  canComment: boolean;
}

function CommentItem({
  comment,
  postId,
  rootId,
  names,
  viewer,
  canComment,
}: CommentItemProps) {
  const t = useTranslations("pulse.comments");
  const format = useFormatter();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [editBody, setEditBody] = useState(comment.body);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const editor = toEditorText(comment.body, names);

  const save = () =>
    startTransition(async () => {
      const result = await editCommentAction(comment.id, editBody);
      if (result.ok) setEditing(false);
      else setError(result.error);
    });

  const remove = () => {
    if (!window.confirm(t("confirmDelete"))) return;
    startTransition(async () => {
      const result = await deleteCommentAction(comment.id);
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <li className="space-y-2">
      <div className="flex gap-2">
        <Avatar
          name={comment.author.displayName}
          src={comment.author.photoUrl}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <div className="bg-surface-muted rounded-lg px-3 py-2">
            <Link
              href={`/directory/${comment.author.userId}`}
              className="text-sm font-semibold hover:underline"
            >
              {comment.author.displayName}
            </Link>
            {editing ? (
              <div className="mt-1 space-y-2">
                <MentionTextarea
                  name="body"
                  label={t("editLabel")}
                  maxLength={COMMENT_BODY_MAX}
                  rows={2}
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
            ) : (
              <PostBody body={comment.body} names={names} />
            )}
          </div>
          <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs">
            <time dateTime={comment.createdAt.toISOString()}>
              {format.relativeTime(comment.createdAt, viewer.now)}
            </time>
            {comment.editedAt ? <span>{t("edited")}</span> : null}
            {canComment ? (
              <button
                type="button"
                className="font-medium hover:underline"
                onClick={() => setReplying(true)}
              >
                {t("reply")}
              </button>
            ) : null}
            {comment.canEdit && !editing ? (
              <button
                type="button"
                className="hover:underline"
                onClick={() => setEditing(true)}
              >
                {t("edit")}
              </button>
            ) : null}
            {comment.canDelete ? (
              <button
                type="button"
                className="hover:underline"
                disabled={pending}
                onClick={remove}
              >
                {t("delete")}
              </button>
            ) : null}
            {comment.author.userId !== viewer.userId ? (
              <button
                type="button"
                className="hover:underline"
                onClick={() => setReporting(true)}
              >
                {t("report")}
              </button>
            ) : null}
          </div>
          {error ? <Alert variant="danger">{error}</Alert> : null}
        </div>
      </div>
      {comment.replies.length > 0 ? (
        <ul className="ml-10 space-y-3">
          {comment.replies.map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              postId={postId}
              rootId={rootId}
              names={names}
              viewer={viewer}
              canComment={canComment}
            />
          ))}
        </ul>
      ) : null}
      {replying ? (
        <div className="ml-10">
          <CommentForm
            postId={postId}
            parentId={rootId}
            viewer={viewer}
            autoFocus
            onDone={() => setReplying(false)}
          />
        </div>
      ) : null}
      {reporting ? (
        <ReportDialog
          target={{ commentId: comment.id }}
          open={reporting}
          onClose={() => setReporting(false)}
        />
      ) : null}
    </li>
  );
}

interface CommentThreadProps {
  postId: string;
  comments: CommentView[];
  names: Readonly<Record<string, string>>;
  viewer: CommentItemProps["viewer"];
  canComment: boolean;
}

export function CommentThread({
  postId,
  comments,
  names,
  viewer,
  canComment,
}: CommentThreadProps) {
  if (comments.length === 0) return null;
  return (
    <ul className="space-y-3">
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          postId={postId}
          rootId={comment.id}
          names={names}
          viewer={viewer}
          canComment={canComment}
        />
      ))}
    </ul>
  );
}
