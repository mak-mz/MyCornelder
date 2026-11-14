"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ContentStatus } from "@/generated/prisma/enums";
import type { ActionResult } from "@/lib/actions";
import { changeStatusAction, deleteArticleAction } from "@/modules/news/actions";

interface StatusActionsProps {
  articleId: string;
  current: ContentStatus;
  transitions: readonly ContentStatus[];
  scheduledFor: string;
  canDelete: boolean;
}

const initialState: ActionResult = { ok: false, error: "" };

const VARIANT: Record<ContentStatus, "primary" | "secondary" | "danger" | "accent"> = {
  DRAFT: "secondary",
  IN_REVIEW: "secondary",
  SCHEDULED: "accent",
  PUBLISHED: "primary",
  ARCHIVED: "danger",
};

const ONE_HOUR_MS = 60 * 60 * 1000;

function defaultScheduleValue(): string {
  const next = new Date(Date.now() + ONE_HOUR_MS);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
}

export function StatusActions({
  articleId,
  transitions,
  scheduledFor,
  canDelete,
}: StatusActionsProps) {
  const t = useTranslations("news");
  const [state, formAction, pending] = useActionState(changeStatusAction, initialState);
  const [scheduleValue] = useState(() => scheduledFor || defaultScheduleValue());
  const canSchedule = transitions.includes("SCHEDULED");

  return (
    <div className="space-y-4">
      {state.ok ? <Alert variant="success">{t("statusChanged")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      {canSchedule ? (
        <form action={formAction} className="space-y-2">
          <input type="hidden" name="articleId" value={articleId} />
          <input type="hidden" name="status" value="SCHEDULED" />
          <Label htmlFor="scheduledFor">{t("scheduleFor")}</Label>
          <div className="flex gap-2">
            <Input
              id="scheduledFor"
              name="scheduledFor"
              type="datetime-local"
              defaultValue={scheduleValue}
              required
            />
            <Button type="submit" variant="accent" disabled={pending}>
              {t("transitions.SCHEDULED")}
            </Button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {transitions
          .filter((status) => status !== "SCHEDULED")
          .map((status) => (
            <form key={status} action={formAction}>
              <input type="hidden" name="articleId" value={articleId} />
              <input type="hidden" name="status" value={status} />
              <Button type="submit" variant={VARIANT[status]} disabled={pending}>
                {t(`transitions.${status}`)}
              </Button>
            </form>
          ))}
        {canDelete ? (
          <form
            action={deleteArticleAction.bind(null, articleId)}
            onSubmit={(event) => {
              if (!window.confirm(t("confirmDelete"))) event.preventDefault();
            }}
          >
            <Button type="submit" variant="ghost" className="text-danger">
              {t("delete")}
            </Button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
