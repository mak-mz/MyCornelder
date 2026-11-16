"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { reportAction } from "@/modules/pulse/actions";
import { REPORT_DETAILS_MAX, REPORT_REASONS } from "@/modules/pulse/constants";

interface ReportDialogProps {
  target: { postId: string } | { commentId: string };
  open: boolean;
  onClose: () => void;
}

const INITIAL: ActionResult = { ok: false, error: "" };

/** Native <dialog>: focus trapping and Escape come from the browser. */
export function ReportDialog({ target, open, onClose }: ReportDialogProps) {
  const t = useTranslations("pulse.report");
  const ref = useRef<HTMLDialogElement>(null);
  const [state, formAction, pending] = useActionState(reportAction, INITIAL);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="report-title"
      className="border-border bg-surface text-foreground m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border p-0 shadow-lg backdrop:bg-black/40"
    >
      <form action={formAction} className="space-y-4 p-5">
        <h2 id="report-title" className="text-base font-semibold">
          {t("title")}
        </h2>
        {state.ok ? (
          <>
            <p role="status" className="text-sm">
              {t("thanks")}
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={onClose}>
                {t("close")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">{t("intro")}</p>
            {"postId" in target ? (
              <input type="hidden" name="postId" value={target.postId} />
            ) : (
              <input type="hidden" name="commentId" value={target.commentId} />
            )}
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">{t("reason")}</legend>
              {REPORT_REASONS.map((reason, index) => (
                <label key={reason} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="reason"
                    value={reason}
                    defaultChecked={index === 0}
                    className="accent-primary"
                  />
                  {t(`reasons.${reason}`)}
                </label>
              ))}
            </fieldset>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">{t("details")}</span>
              <Textarea name="details" rows={3} maxLength={REPORT_DETAILS_MAX} />
            </label>
            {state.error ? <Alert variant="danger">{state.error}</Alert> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={pending}>
                {t("submit")}
              </Button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
