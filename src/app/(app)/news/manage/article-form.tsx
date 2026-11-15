"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveArticleAction } from "@/modules/news/actions";
import type { AudienceMode, AudienceSelection } from "@/modules/news/audience";

export interface ArticleFormValues {
  id?: string;
  title: string;
  summary: string;
  body: string;
  categoryId: string | null;
  departmentId: string | null;
  featuredImage: { id: string; kind: string } | null;
  urgency: "NORMAL" | "IMPORTANT" | "URGENT";
  isFeatured: boolean;
  isPinned: boolean;
  requiresReadConfirm: boolean;
  allowComments: boolean;
  allowReactions: boolean;
  tags: string;
  audience: AudienceSelection;
}

interface Option {
  id: string;
  name: string;
}

interface ArticleFormProps {
  values: ArticleFormValues;
  categories: Option[];
  departments: Option[];
  locations: Option[];
  roles: { key: string; name: string }[];
  /** `null` = unrestricted; otherwise the departments the author may target. */
  restrictedDepartmentIds: string[] | null;
  canPublish: boolean;
}

const initialState: ActionResult<{ id: string }> = { ok: false, error: "" };

export function ArticleForm({
  values,
  categories,
  departments,
  locations,
  roles,
  restrictedDepartmentIds,
  canPublish,
}: ArticleFormProps) {
  const t = useTranslations("news.form");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(saveArticleAction, initialState);
  const [audienceMode, setAudienceMode] = useState<AudienceMode>(values.audience.mode);
  const errors = state.ok ? undefined : state.fieldErrors;

  const allowedDepartments =
    restrictedDepartmentIds === null
      ? departments
      : departments.filter((department) =>
          restrictedDepartmentIds.includes(department.id),
        );

  return (
    <form action={formAction} className="space-y-8">
      {values.id ? <input type="hidden" name="articleId" value={values.id} /> : null}
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <section className="space-y-4">
        <FormField id="title" label={t("title")} required errors={errors?.title}>
          <Input
            name="title"
            defaultValue={values.title}
            maxLength={160}
            required
            {...fieldControlProps("title", errors?.title)}
          />
        </FormField>
        <FormField
          id="summary"
          label={t("summary")}
          required
          errors={errors?.summary}
          hint={t("summaryHint")}
        >
          <Textarea
            name="summary"
            defaultValue={values.summary}
            maxLength={400}
            required
            className="min-h-20"
            {...fieldControlProps("summary", errors?.summary, t("summaryHint"))}
          />
        </FormField>
        <MediaField
          name="featuredImageId"
          purpose="news"
          label={t("featuredImage")}
          allowVideo
          defaultValue={values.featuredImage}
        />
        <FormField
          id="body"
          label={t("body")}
          required
          errors={errors?.body}
          hint={t("bodyHint")}
        >
          <Textarea
            name="body"
            defaultValue={values.body}
            required
            className="min-h-80 font-mono text-[13px]"
            {...fieldControlProps("body", errors?.body, t("bodyHint"))}
          />
        </FormField>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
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
        <FormField
          id="departmentId"
          label={t("department")}
          errors={errors?.departmentId}
          hint={restrictedDepartmentIds ? t("departmentRestricted") : undefined}
        >
          <Select
            id="departmentId"
            name="departmentId"
            defaultValue={values.departmentId ?? ""}
            required={restrictedDepartmentIds !== null}
          >
            {restrictedDepartmentIds === null ? (
              <option value="">{t("companyWide")}</option>
            ) : null}
            {allowedDepartments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="urgency" label={t("urgency")} errors={errors?.urgency}>
          <Select id="urgency" name="urgency" defaultValue={values.urgency}>
            <option value="NORMAL">{t("urgencyNormal")}</option>
            <option value="IMPORTANT">{t("urgencyImportant")}</option>
            <option value="URGENT">{t("urgencyUrgent")}</option>
          </Select>
        </FormField>
        <FormField id="tags" label={t("tags")} errors={errors?.tags} hint={t("tagsHint")}>
          <Input
            name="tags"
            defaultValue={values.tags}
            {...fieldControlProps("tags", errors?.tags, t("tagsHint"))}
          />
        </FormField>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("audience")}</h2>
        <Select
          id="audienceMode"
          name="audienceMode"
          value={audienceMode}
          onChange={(event) => setAudienceMode(event.target.value as AudienceMode)}
          className="sm:w-72"
        >
          <option value="all">{t("audienceAll")}</option>
          <option value="department">{t("audienceDepartment")}</option>
          <option value="location">{t("audienceLocation")}</option>
          <option value="role">{t("audienceRole")}</option>
        </Select>
        {audienceMode === "department" ? (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="text-muted-foreground mb-1 text-xs">
              {t("pickDepartments")}
            </legend>
            {allowedDepartments.map((department) => (
              <Checkbox
                key={department.id}
                id={`aud-dep-${department.id}`}
                name="audienceDepartmentIds"
                value={department.id}
                defaultChecked={values.audience.departmentIds.includes(department.id)}
                label={department.name}
              />
            ))}
          </fieldset>
        ) : null}
        {audienceMode === "location" ? (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="text-muted-foreground mb-1 text-xs">
              {t("pickLocations")}
            </legend>
            {locations.map((location) => (
              <Checkbox
                key={location.id}
                id={`aud-loc-${location.id}`}
                name="audienceLocationIds"
                value={location.id}
                defaultChecked={values.audience.locationIds.includes(location.id)}
                label={location.name}
              />
            ))}
          </fieldset>
        ) : null}
        {audienceMode === "role" ? (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="text-muted-foreground mb-1 text-xs">
              {t("pickRoles")}
            </legend>
            {roles.map((role) => (
              <Checkbox
                key={role.key}
                id={`aud-role-${role.key}`}
                name="audienceRoleKeys"
                value={role.key}
                defaultChecked={values.audience.roleKeys.includes(role.key)}
                label={tRoles(`${role.key}.name`)}
              />
            ))}
          </fieldset>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("options")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Checkbox
            id="requiresReadConfirm"
            name="requiresReadConfirm"
            defaultChecked={values.requiresReadConfirm}
            label={t("requiresReadConfirm")}
            description={t("requiresReadConfirmHint")}
          />
          {canPublish ? (
            <>
              <Checkbox
                id="isFeatured"
                name="isFeatured"
                defaultChecked={values.isFeatured}
                label={t("isFeatured")}
              />
              <Checkbox
                id="isPinned"
                name="isPinned"
                defaultChecked={values.isPinned}
                label={t("isPinned")}
              />
            </>
          ) : null}
          <Checkbox
            id="allowComments"
            name="allowComments"
            defaultChecked={values.allowComments}
            label={t("allowComments")}
          />
          <Checkbox
            id="allowReactions"
            name="allowReactions"
            defaultChecked={values.allowReactions}
            label={t("allowReactions")}
          />
        </div>
      </section>

      <div className="flex justify-end gap-2">
        <Link href="/news/manage" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : values.id ? tCommon("save") : t("createDraft")}
        </Button>
      </div>
    </form>
  );
}
