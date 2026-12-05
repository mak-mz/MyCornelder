"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { archiveTemplateAction } from "@/modules/cards/template-actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Archives a template (after a confirm) or restores an archived one. */
export function ArchiveTemplateButton(props: {
  templateId: string;
  name: string;
  archived: boolean;
}) {
  const t = useTranslations("adminCards.templates.designer");
  const [state, formAction, pending] = useActionState(
    archiveTemplateAction,
    initialState,
  );
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="templateId" value={props.templateId} />
      <input type="hidden" name="archive" value={props.archived ? "no" : "yes"} />
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        onClick={(event) => {
          if (props.archived) return;
          if (!window.confirm(t("archiveConfirm", { name: props.name }))) {
            event.preventDefault();
          }
        }}
      >
        {props.archived ? t("restore") : t("archive")}
      </Button>
      <div aria-live="polite">
        {state.ok ? (
          <Alert variant="success">
            {props.archived ? t("archivedDone") : t("restoredDone")}
          </Alert>
        ) : null}
        {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      </div>
    </form>
  );
}
