"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import {
  changeCardStatusAction,
  changeCardTemplateAction,
  reissueCardAction,
} from "@/modules/cards/admin-actions";

type StatusAction = "suspend" | "restore" | "revoke";

interface CardAdminControlsProps {
  cardId: string;
  holderName: string;
  /** The status changes the card's current status allows (worked out on the server). */
  actions: readonly StatusAction[];
  /** False for a suspended card: restore or revoke it first. */
  canReissue: boolean;
  templateId: string;
  templates: readonly { id: string; name: string }[];
}

const initialState: ActionResult = { ok: false, error: "" };

function Result({ state }: { state: ActionResult }) {
  const t = useTranslations("adminCards.card");
  return (
    <div aria-live="polite">
      {state.ok ? <Alert variant="success">{t("done")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
    </div>
  );
}

/** Status changes, reissue and template choice for one card. */
export function CardAdminControls(props: CardAdminControlsProps) {
  return (
    <div className="space-y-6">
      <StatusForm {...props} />
      <TemplateForm {...props} />
      <ReissueForm {...props} />
    </div>
  );
}

const STATUS_VARIANT: Record<StatusAction, "secondary" | "danger"> = {
  suspend: "secondary",
  restore: "secondary",
  revoke: "danger",
};

function StatusForm({ cardId, holderName, actions }: CardAdminControlsProps) {
  const t = useTranslations("adminCards.card");
  const [state, formAction, pending] = useActionState(
    changeCardStatusAction,
    initialState,
  );
  if (actions.length === 0) return null;
  return (
    <form action={formAction} className="space-y-3">
      <h2 className="text-base font-semibold">{t("actions")}</h2>
      <input type="hidden" name="cardId" value={cardId} />
      <div className="flex flex-wrap gap-3">
        {actions.map((action) => (
          <Button
            key={action}
            type="submit"
            name="action"
            value={action}
            variant={STATUS_VARIANT[action]}
            disabled={pending}
            onClick={(event) => {
              if (action !== "revoke") return;
              if (!window.confirm(t("revokeConfirm", { name: holderName }))) {
                event.preventDefault();
              }
            }}
          >
            {t(action)}
          </Button>
        ))}
      </div>
      <Result state={state} />
    </form>
  );
}

function TemplateForm({ cardId, templateId, templates }: CardAdminControlsProps) {
  const t = useTranslations("adminCards.card");
  const [state, formAction, pending] = useActionState(
    changeCardTemplateAction,
    initialState,
  );
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="cardId" value={cardId} />
      <label htmlFor="card-template" className="block text-base font-semibold">
        {t("changeTemplate")}
      </label>
      <div className="flex flex-wrap gap-3">
        <Select
          id="card-template"
          name="templateId"
          defaultValue={templateId}
          className="md:w-64"
        >
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary" disabled={pending}>
          {t("saveTemplate")}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

function ReissueForm({ cardId, holderName, canReissue }: CardAdminControlsProps) {
  const t = useTranslations("adminCards.card");
  const [state, formAction, pending] = useActionState(reissueCardAction, initialState);
  if (!canReissue) {
    return <p className="text-muted-foreground text-sm">{t("reissueSuspended")}</p>;
  }
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="cardId" value={cardId} />
      <p className="text-muted-foreground text-sm">{t("reissueHint")}</p>
      <Button
        type="submit"
        variant="secondary"
        disabled={pending}
        onClick={(event) => {
          if (!window.confirm(t("reissueConfirm", { name: holderName }))) {
            event.preventDefault();
          }
        }}
      >
        {t("reissue")}
      </Button>
      <Result state={state} />
    </form>
  );
}
