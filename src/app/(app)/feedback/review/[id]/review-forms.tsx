"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { addCommentAction, reviewStatusAction } from "@/modules/feedback/actions";
import { FEEDBACK_STATUSES } from "@/modules/feedback/schemas";

const initialState: ActionResult = { ok: false, error: "" };

interface ReviewStatusFormProps {
  feedbackId: string;
  status: string;
  priority: string;
  assigneeId: string | null;
  reviewers: { id: string; name: string }[];
}

export function ReviewStatusForm({
  feedbackId,
  status,
  priority,
  assigneeId,
  reviewers,
}: ReviewStatusFormProps) {
  const t = useTranslations("feedback");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(reviewStatusAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="feedbackId" value={feedbackId} />
      {state.ok ? <Alert variant="success">{t("reviewSaved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="status" label={t("columns.status")}>
        <Select id="status" name="status" defaultValue={status}>
          {FEEDBACK_STATUSES.map((entry) => (
            <option key={entry} value={entry}>
              {t(`status.${entry}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="priority" label={t("columns.priority")}>
        <Select id="priority" name="priority" defaultValue={priority}>
          <option value="LOW">{t("priority.LOW")}</option>
          <option value="MEDIUM">{t("priority.MEDIUM")}</option>
          <option value="HIGH">{t("priority.HIGH")}</option>
        </Select>
      </FormField>
      <FormField id="assigneeId" label={t("assignee")}>
        <Select id="assigneeId" name="assigneeId" defaultValue={assigneeId ?? ""}>
          <option value="">{t("unassigned")}</option>
          {reviewers.map((reviewer) => (
            <option key={reviewer.id} value={reviewer.id}>
              {reviewer.name}
            </option>
          ))}
        </Select>
      </FormField>
      <Button type="submit" disabled={pending} aria-busy={pending} className="w-full">
        {pending ? tCommon("loading") : tCommon("save")}
      </Button>
    </form>
  );
}

interface CommentFormProps {
  feedbackId: string;
  /** Replies to the submitter are impossible for anonymous feedback. */
  canReplyToAuthor: boolean;
}

export function CommentForm({ feedbackId, canReplyToAuthor }: CommentFormProps) {
  const t = useTranslations("feedback");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(addCommentAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="feedbackId" value={feedbackId} />
      {state.ok ? <Alert variant="success">{t("commentSaved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="comment-body" label={t("addComment")} errors={errors?.body}>
        <Textarea
          name="body"
          required
          maxLength={3000}
          className="min-h-24"
          {...fieldControlProps("comment-body", errors?.body)}
        />
      </FormField>
      {canReplyToAuthor ? (
        <Checkbox
          id="isInternal"
          name="isInternal"
          defaultChecked
          label={t("internalNote")}
          description={t("internalNoteHint")}
        />
      ) : (
        <>
          <input type="hidden" name="isInternal" value="on" />
          <p className="text-muted-foreground text-xs">{t("anonymousNoReply")}</p>
        </>
      )}
      <Button type="submit" variant="secondary" disabled={pending} aria-busy={pending}>
        {pending ? tCommon("loading") : t("postComment")}
      </Button>
    </form>
  );
}
