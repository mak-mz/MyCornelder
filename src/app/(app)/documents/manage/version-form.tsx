"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { addVersionAction } from "@/modules/documents/actions";

interface VersionFormProps {
  documentId: string;
  storageConfigured: boolean;
}

const initialState: ActionResult = { ok: false, error: "" };

export function VersionForm({ documentId, storageConfigured }: VersionFormProps) {
  const t = useTranslations("documents.form");
  const [state, formAction, pending] = useActionState(addVersionAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-4" encType="multipart/form-data">
      <input type="hidden" name="documentId" value={documentId} />
      {state.ok ? <Alert variant="success">{t("versionAdded")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {!storageConfigured ? <Alert variant="warning">{t("storageWarning")}</Alert> : null}
      <FormField
        id="version-file"
        label={t("file")}
        required
        errors={errors?.file}
        hint={t("fileHint")}
      >
        <Input
          name="file"
          type="file"
          required
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg"
          className="file:bg-surface-muted h-auto py-1.5 file:mr-3 file:rounded file:border-0 file:px-3 file:py-1.5 file:text-sm"
          {...fieldControlProps("version-file", errors?.file, t("fileHint"))}
        />
      </FormField>
      <FormField id="changeNote" label={t("changeNote")} errors={errors?.changeNote}>
        <Input
          name="changeNote"
          maxLength={500}
          {...fieldControlProps("changeNote", errors?.changeNote)}
        />
      </FormField>
      <Button
        type="submit"
        variant="secondary"
        disabled={pending || !storageConfigured}
        aria-busy={pending}
      >
        {pending ? t("uploading") : t("addVersion")}
      </Button>
    </form>
  );
}
