"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MediaField } from "@/components/media/media-field";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveStatementAction } from "@/modules/statements/actions";
import { STATEMENT_KINDS, type StatementKind } from "@/modules/statements/kinds";

const initialState: ActionResult = { ok: false, error: "" };

export interface StatementFormValues {
  id: string | null;
  kind: StatementKind;
  title: string;
  body: string;
  mediaId: string | null;
}

/** Adds a statement, or edits the one chosen in the list. */
export function StatementForm({ values }: { values: StatementFormValues }) {
  const t = useTranslations("admin.statements");
  const [state, formAction, pending] = useActionState(
    saveStatementAction.bind(null, values.id),
    initialState,
  );

  return (
    <form key={values.id ?? "new"} action={formAction} className="space-y-4">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="statement-kind" label={t("kind")}>
        <Select id="statement-kind" name="kind" defaultValue={values.kind}>
          {STATEMENT_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="statement-title" label={t("statementTitle")}>
        <Input
          id="statement-title"
          name="title"
          required
          maxLength={80}
          defaultValue={values.title}
        />
      </FormField>
      <FormField id="statement-body" label={t("body")} hint={t("bodyHint")}>
        <Textarea
          id="statement-body"
          name="body"
          required
          rows={5}
          maxLength={400}
          defaultValue={values.body}
          aria-describedby="statement-body-hint"
        />
      </FormField>
      <MediaField
        name="mediaId"
        purpose="statement"
        label={t("image")}
        defaultValue={values.mediaId ? { id: values.mediaId, kind: "image" } : null}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {t("save")}
        </Button>
        {values.id ? (
          <Link href="/admin/statements" className={buttonVariants({ variant: "ghost" })}>
            {t("cancelEdit")}
          </Link>
        ) : null}
      </div>
    </form>
  );
}
