"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import { createTemplateAction } from "@/modules/cards/template-actions";

const initialState: ActionResult = { ok: false, error: "" };

/** A new template, from the Cornelder design or as a copy; opens in the designer. */
export function CreateTemplateForm({
  templates,
}: {
  templates: readonly { id: string; name: string }[];
}) {
  const t = useTranslations("adminCards.templates.list");
  const [state, formAction, pending] = useActionState(createTemplateAction, initialState);
  const errors = !state.ok && state.error ? [state.error] : undefined;
  return (
    <form
      action={formAction}
      className="grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]"
    >
      <FormField id="new-template-name" label={t("newName")} errors={errors} required>
        <Input
          {...fieldControlProps("new-template-name", errors)}
          name="name"
          maxLength={80}
          required
        />
      </FormField>
      <FormField id="new-template-from" label={t("copyFrom")}>
        <Select id="new-template-from" name="copyFrom" defaultValue="">
          <option value="">{t("builtIn")}</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {t("copyOf", { name: template.name })}
            </option>
          ))}
        </Select>
      </FormField>
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {t("create")}
      </Button>
    </form>
  );
}
