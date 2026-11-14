"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { updateDepartmentAction } from "@/modules/departments/actions";

interface DepartmentFormProps {
  department: {
    id: string;
    slug: string;
    description: string | null;
    email: string | null;
    phoneExt: string | null;
  };
}

const initialState: ActionResult = { ok: false, error: "" };

export function DepartmentForm({ department }: DepartmentFormProps) {
  const t = useTranslations("departments");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    updateDepartmentAction,
    initialState,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="departmentId" value={department.id} />
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <FormField
        id="description"
        label={t("fields.description")}
        errors={errors?.description}
      >
        <Textarea
          name="description"
          defaultValue={department.description ?? ""}
          maxLength={2000}
          className="min-h-36"
          {...fieldControlProps("description", errors?.description)}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="email" label={t("fields.email")} errors={errors?.email}>
          <Input
            name="email"
            type="email"
            defaultValue={department.email ?? ""}
            {...fieldControlProps("email", errors?.email)}
          />
        </FormField>
        <FormField id="phoneExt" label={t("fields.phoneExt")} errors={errors?.phoneExt}>
          <Input
            name="phoneExt"
            defaultValue={department.phoneExt ?? ""}
            inputMode="numeric"
            {...fieldControlProps("phoneExt", errors?.phoneExt)}
          />
        </FormField>
      </div>

      <div className="flex justify-end gap-2">
        <Link
          href={`/departments/${department.slug}`}
          className={buttonVariants({ variant: "ghost" })}
        >
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
