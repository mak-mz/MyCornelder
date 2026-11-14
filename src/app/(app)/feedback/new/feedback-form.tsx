"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { submitFeedbackAction } from "@/modules/feedback/actions";

interface FeedbackFormProps {
  categories: { id: string; name: string }[];
  anonymousAllowed: boolean;
}

const initialState: ActionResult = { ok: false, error: "" };

export function FeedbackForm({ categories, anonymousAllowed }: FeedbackFormProps) {
  const t = useTranslations("feedback.form");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(submitFeedbackAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-6">
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <FormField id="subject" label={t("subject")} required errors={errors?.subject}>
        <Input
          name="subject"
          maxLength={160}
          required
          {...fieldControlProps("subject", errors?.subject)}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="categoryId" label={t("category")} errors={errors?.categoryId}>
          <Select id="categoryId" name="categoryId" defaultValue="">
            <option value="">{t("noCategory")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="priority" label={t("priority")} errors={errors?.priority}>
          <Select id="priority" name="priority" defaultValue="MEDIUM">
            <option value="LOW">{t("priorityLow")}</option>
            <option value="MEDIUM">{t("priorityMedium")}</option>
            <option value="HIGH">{t("priorityHigh")}</option>
          </Select>
        </FormField>
      </div>
      <FormField
        id="body"
        label={t("body")}
        required
        errors={errors?.body}
        hint={t("bodyHint")}
      >
        <Textarea
          name="body"
          required
          className="min-h-40"
          maxLength={5000}
          {...fieldControlProps("body", errors?.body, t("bodyHint"))}
        />
      </FormField>

      {anonymousAllowed ? (
        <Checkbox
          id="isAnonymous"
          name="isAnonymous"
          label={t("anonymous")}
          description={t("anonymousHint")}
        />
      ) : (
        <p className="text-muted-foreground text-xs">{t("anonymousDisabled")}</p>
      )}

      <div className="flex justify-end gap-2">
        <Link href="/feedback" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
