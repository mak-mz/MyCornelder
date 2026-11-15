"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveContactsAction } from "@/modules/oncall/actions";

const initialState: ActionResult = { ok: false, error: "" };

/** Emergency contacts as plain lines: "Name | number". */
export function ContactsForm({ text }: { text: string }) {
  const t = useTranslations("admin.onCall");
  const [state, formAction, pending] = useActionState(saveContactsAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="emergency-contacts" label={t("contacts")} hint={t("contactsHint")}>
        <Textarea
          id="emergency-contacts"
          name="contacts"
          defaultValue={text}
          rows={7}
          placeholder={"Bombeiros | 198\nSegurança do Porto | +258 …"}
          className="font-mono text-sm"
        />
      </FormField>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {t("saveContacts")}
      </Button>
    </form>
  );
}
