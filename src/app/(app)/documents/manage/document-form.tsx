"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { createDocumentAction, updateDocumentAction } from "@/modules/documents/actions";

type AccessMode = "all" | "department" | "role";

export interface DocumentFormValues {
  id?: string;
  slug?: string;
  title: string;
  description: string;
  folderId: string | null;
  departmentId: string | null;
  tags: string;
  requiresAcknowledge: boolean;
  isSensitive: boolean;
  effectiveDate: string;
  reviewDate: string;
  accessMode: AccessMode;
  accessDepartmentIds: string[];
  accessRoleKeys: string[];
}

interface Option {
  id: string;
  name: string;
}

interface DocumentFormProps {
  values: DocumentFormValues;
  folders: Option[];
  departments: Option[];
  roles: { key: string; name: string }[];
  storageConfigured: boolean;
}

const ACCEPTED_EXTENSIONS =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg";
const FILE_INPUT_CLASS =
  "h-auto py-1.5 file:mr-3 file:rounded file:border-0 file:bg-surface-muted file:px-3 file:py-1.5 file:text-sm";

const initialState: ActionResult = { ok: false, error: "" };

export function DocumentForm({
  values,
  folders,
  departments,
  roles,
  storageConfigured,
}: DocumentFormProps) {
  const t = useTranslations("documents.form");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const isEdit = Boolean(values.id);
  const [state, formAction, pending] = useActionState(
    isEdit ? updateDocumentAction : createDocumentAction,
    initialState,
  );
  const [accessMode, setAccessMode] = useState<AccessMode>(values.accessMode);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-8" encType="multipart/form-data">
      {values.id ? <input type="hidden" name="documentId" value={values.id} /> : null}
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {!isEdit && !storageConfigured ? (
        <Alert variant="warning">{t("storageWarning")}</Alert>
      ) : null}

      <section className="space-y-4">
        {!isEdit ? (
          <FormField
            id="file"
            label={t("file")}
            required
            errors={errors?.file}
            hint={t("fileHint")}
          >
            <Input
              name="file"
              type="file"
              required
              accept={ACCEPTED_EXTENSIONS}
              className={FILE_INPUT_CLASS}
              {...fieldControlProps("file", errors?.file, t("fileHint"))}
            />
          </FormField>
        ) : null}
        <FormField id="title" label={t("title")} required errors={errors?.title}>
          <Input
            name="title"
            defaultValue={values.title}
            maxLength={160}
            required
            {...fieldControlProps("title", errors?.title)}
          />
        </FormField>
        <FormField id="description" label={t("description")} errors={errors?.description}>
          <Textarea
            name="description"
            defaultValue={values.description}
            maxLength={2000}
            {...fieldControlProps("description", errors?.description)}
          />
        </FormField>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <FormField id="folderId" label={t("folder")} errors={errors?.folderId}>
          <Select id="folderId" name="folderId" defaultValue={values.folderId ?? ""}>
            <option value="">{t("noFolder")}</option>
            {folders.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="departmentId"
          label={t("department")}
          errors={errors?.departmentId}
        >
          <Select
            id="departmentId"
            name="departmentId"
            defaultValue={values.departmentId ?? ""}
          >
            <option value="">{t("companyWide")}</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="effectiveDate"
          label={t("effectiveDate")}
          errors={errors?.effectiveDate}
        >
          <Input
            id="effectiveDate"
            name="effectiveDate"
            type="date"
            defaultValue={values.effectiveDate}
          />
        </FormField>
        <FormField id="reviewDate" label={t("reviewDate")} errors={errors?.reviewDate}>
          <Input
            id="reviewDate"
            name="reviewDate"
            type="date"
            defaultValue={values.reviewDate}
          />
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
        <h2 className="text-base font-semibold">{t("access")}</h2>
        <Select
          id="accessMode"
          name="accessMode"
          value={accessMode}
          onChange={(event) => setAccessMode(event.target.value as AccessMode)}
          className="sm:w-72"
        >
          <option value="all">{t("accessAll")}</option>
          <option value="department">{t("accessDepartment")}</option>
          <option value="role">{t("accessRole")}</option>
        </Select>
        {accessMode === "department" ? (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="text-muted-foreground mb-1 text-xs">
              {t("pickDepartments")}
            </legend>
            {departments.map((department) => (
              <Checkbox
                key={department.id}
                id={`acc-dep-${department.id}`}
                name="accessDepartmentIds"
                value={department.id}
                defaultChecked={values.accessDepartmentIds.includes(department.id)}
                label={department.name}
              />
            ))}
          </fieldset>
        ) : null}
        {accessMode === "role" ? (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="text-muted-foreground mb-1 text-xs">
              {t("pickRoles")}
            </legend>
            {roles.map((role) => (
              <Checkbox
                key={role.key}
                id={`acc-role-${role.key}`}
                name="accessRoleKeys"
                value={role.key}
                defaultChecked={values.accessRoleKeys.includes(role.key)}
                label={tRoles(`${role.key}.name`)}
              />
            ))}
          </fieldset>
        ) : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("options")}</h2>
        <Checkbox
          id="requiresAcknowledge"
          name="requiresAcknowledge"
          defaultChecked={values.requiresAcknowledge}
          label={t("requiresAcknowledge")}
          description={t("requiresAcknowledgeHint")}
        />
        <Checkbox
          id="isSensitive"
          name="isSensitive"
          defaultChecked={values.isSensitive}
          label={t("isSensitive")}
          description={t("isSensitiveHint")}
        />
      </section>

      <div className="flex justify-end gap-2">
        <Link
          href={values.slug ? `/documents/${values.slug}` : "/documents"}
          className={buttonVariants({ variant: "ghost" })}
        >
          {tCommon("cancel")}
        </Link>
        <Button
          type="submit"
          disabled={pending || (!isEdit && !storageConfigured)}
          aria-busy={pending}
        >
          {pending ? t("uploading") : isEdit ? tCommon("save") : t("create")}
        </Button>
      </div>
    </form>
  );
}
