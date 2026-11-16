"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { createRecognitionAction } from "@/modules/recognition/actions";
import { RECOGNITION_KINDS } from "@/modules/recognition/schemas";

interface RecognitionFormProps {
  recipients: { userId: string; displayName: string }[];
  categories: { id: string; name: string }[];
  currentUserId: string;
  /** Filled in when arriving from "Dar os parabéns" on the dashboard. */
  prefill?: { recipientId: string; kind: string; title: string };
}

const initialState: ActionResult<{ approved: boolean }> = { ok: false, error: "" };

export function RecognitionForm({
  recipients,
  categories,
  currentUserId,
  prefill,
}: RecognitionFormProps) {
  const t = useTranslations("recognition");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    createRecognitionAction,
    initialState,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-4">
      {state.ok ? (
        <Alert variant="success">
          {state.data.approved ? t("publishedNow") : t("sentForModeration")}
        </Alert>
      ) : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <FormField
          id="recipientId"
          label={t("form.recipient")}
          errors={errors?.recipientId}
        >
          <Select
            id="recipientId"
            name="recipientId"
            defaultValue={prefill?.recipientId ?? ""}
          >
            <option value="">{t("form.team")}</option>
            {recipients
              .filter((recipient) => recipient.userId !== currentUserId)
              .map((recipient) => (
                <option key={recipient.userId} value={recipient.userId}>
                  {recipient.displayName}
                </option>
              ))}
          </Select>
        </FormField>
        <FormField id="kind" label={t("form.kind")} errors={errors?.kind}>
          <Select id="kind" name="kind" defaultValue={prefill?.kind ?? "THANK_YOU"}>
            {RECOGNITION_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </FormField>
      </div>
      {categories.length > 0 ? (
        <FormField id="categoryId" label={t("form.category")} errors={errors?.categoryId}>
          <Select id="categoryId" name="categoryId" defaultValue="">
            <option value="">{t("form.noCategory")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}
      <FormField id="title" label={t("form.title")} required errors={errors?.title}>
        <Input
          name="title"
          maxLength={140}
          required
          defaultValue={prefill?.title}
          placeholder={t("form.titlePlaceholder")}
          {...fieldControlProps("title", errors?.title)}
        />
      </FormField>
      <FormField id="body" label={t("form.body")} errors={errors?.body}>
        <Textarea
          name="body"
          maxLength={1500}
          className="min-h-24"
          {...fieldControlProps("body", errors?.body)}
        />
      </FormField>
      <MediaField name="imageId" purpose="recognition" label={t("form.image")} />
      <div className="flex justify-end">
        <Button type="submit" variant="accent" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : t("form.submit")}
        </Button>
      </div>
    </form>
  );
}
