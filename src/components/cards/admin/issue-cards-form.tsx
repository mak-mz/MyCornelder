"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { type IssueSummary, issueCardsAction } from "@/modules/cards/admin-actions";

interface IssueCardsFormProps {
  /** The table's row checkboxes join this form through their `form` attribute. */
  formId: string;
  filters: { q?: string; departmentId?: string; locationId?: string };
}

const initialState: ActionResult<IssueSummary> = { ok: false, error: "" };

/** Issue cards to the ticked people, or to everyone without one in the filter. */
export function IssueCardsForm({ formId, filters }: IssueCardsFormProps) {
  const t = useTranslations("adminCards.people");
  const [state, formAction, pending] = useActionState(issueCardsAction, initialState);

  return (
    <form id={formId} action={formAction} className="space-y-3">
      {Object.entries(filters).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="mode" value="selected" disabled={pending}>
          {t("issueSelected")}
        </Button>
        <Button
          type="submit"
          name="mode"
          value="all"
          variant="secondary"
          disabled={pending}
          onClick={(event) => {
            if (!window.confirm(t("issueAllConfirm"))) event.preventDefault();
          }}
        >
          {t("issueAll")}
        </Button>
      </div>
      <div aria-live="polite">
        {state.ok ? (
          <Alert variant="success">{t("issued", { ...state.data })}</Alert>
        ) : null}
        {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      </div>
    </form>
  );
}
