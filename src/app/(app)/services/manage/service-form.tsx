"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { AudienceFields } from "@/components/forms/audience-fields";
import { SERVICE_ICON_KEYS } from "@/components/services/service-icon";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import type { AudienceSelection } from "@/modules/news/audience";
import { saveServiceAction } from "@/modules/services/actions";

export interface ServiceFormValues {
  id?: string;
  title: string;
  description: string;
  icon: string;
  url: string;
  isExternal: boolean;
  categoryId: string | null;
  sortOrder: number;
  isActive: boolean;
  audience: AudienceSelection;
}

interface Option {
  id: string;
  name: string;
}

interface ServiceFormProps {
  values: ServiceFormValues;
  categories: Option[];
  departments: Option[];
  roles: { key: string; name: string }[];
}

const initialState: ActionResult = { ok: false, error: "" };

export function ServiceForm({
  values,
  categories,
  departments,
  roles,
}: ServiceFormProps) {
  const t = useTranslations("services.form");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(saveServiceAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-8">
      {values.id ? <input type="hidden" name="serviceId" value={values.id} /> : null}
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <FormField id="title" label={t("title")} required errors={errors?.title}>
          <Input
            name="title"
            defaultValue={values.title}
            maxLength={120}
            required
            {...fieldControlProps("title", errors?.title)}
          />
        </FormField>
        <FormField
          id="url"
          label={t("url")}
          required
          errors={errors?.url}
          hint={t("urlHint")}
        >
          <Input
            name="url"
            defaultValue={values.url}
            required
            inputMode="url"
            {...fieldControlProps("url", errors?.url, t("urlHint"))}
          />
        </FormField>
        <FormField id="description" label={t("description")} errors={errors?.description}>
          <Input
            name="description"
            defaultValue={values.description}
            maxLength={300}
            {...fieldControlProps("description", errors?.description)}
          />
        </FormField>
        <FormField id="categoryId" label={t("category")} errors={errors?.categoryId}>
          <Select
            id="categoryId"
            name="categoryId"
            defaultValue={values.categoryId ?? ""}
          >
            <option value="">{t("noCategory")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="icon" label={t("icon")} errors={errors?.icon}>
          <Select id="icon" name="icon" defaultValue={values.icon}>
            {SERVICE_ICON_KEYS.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="sortOrder"
          label={t("sortOrder")}
          errors={errors?.sortOrder}
          hint={t("sortOrderHint")}
        >
          <Input
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={values.sortOrder}
            {...fieldControlProps("sortOrder", errors?.sortOrder, t("sortOrderHint"))}
          />
        </FormField>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Checkbox
          id="isExternal"
          name="isExternal"
          defaultChecked={values.isExternal}
          label={t("isExternal")}
          description={t("isExternalHint")}
        />
        <Checkbox
          id="isActive"
          name="isActive"
          defaultChecked={values.isActive}
          label={t("isActive")}
        />
      </section>

      <AudienceFields
        value={values.audience}
        departments={departments}
        locations={[]}
        roles={roles}
        withLocation={false}
        idPrefix="svc"
      />

      <div className="flex justify-end gap-2">
        <Link href="/services/manage" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
