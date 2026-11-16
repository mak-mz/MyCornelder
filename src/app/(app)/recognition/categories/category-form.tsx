"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ActionResult } from "@/lib/actions";
import { saveRecognitionCategoryAction } from "@/modules/recognition/actions";
import { CATEGORY_NAME_MAX } from "@/modules/recognition/schemas";

interface CategoryFormProps {
  category?: { id: string; name: string; sortOrder: number; isActive: boolean };
}

const initialState: ActionResult = { ok: false, error: "" };

/** One row of the categories page: edit an existing category or add a new one. */
export function CategoryForm({ category }: CategoryFormProps) {
  const t = useTranslations("recognition.categories");
  const [state, formAction, pending] = useActionState(
    saveRecognitionCategoryAction,
    initialState,
  );
  const prefix = category ? `cat-${category.id}` : "cat-new";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    startTransition(() => formAction(data));
    if (!category) form.reset();
  };

  return (
    <form onSubmit={submit} className="space-y-2" aria-label={category?.name ?? t("new")}>
      {category ? <input type="hidden" name="categoryId" value={category.id} /> : null}
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-48 flex-1 space-y-1 text-sm">
          <span className="text-muted-foreground text-xs">{t("name")}</span>
          <Input
            id={`${prefix}-name`}
            name="name"
            required
            minLength={2}
            maxLength={CATEGORY_NAME_MAX}
            defaultValue={category?.name}
          />
        </label>
        <label className="w-24 space-y-1 text-sm">
          <span className="text-muted-foreground text-xs">{t("order")}</span>
          <Input
            id={`${prefix}-order`}
            name="sortOrder"
            type="number"
            min={0}
            max={999}
            defaultValue={category?.sortOrder ?? 0}
          />
        </label>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={category?.isActive ?? true}
            className="accent-primary size-4"
          />
          {t("active")}
        </label>
        <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
          {category ? t("save") : t("add")}
        </Button>
      </div>
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok ? (
        <p className="text-success text-xs" role="status">
          {t("saved")}
        </p>
      ) : null}
    </form>
  );
}
