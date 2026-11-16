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
import { saveDepartmentAction } from "@/modules/admin/actions";
import {
  DEPARTMENT_KINDS,
  type DepartmentKind,
  ORG_POSITIONS,
  type OrgPosition,
} from "@/modules/departments/organogram";

export interface DepartmentAdminValues {
  id?: string;
  name: string;
  description: string;
  parentId: string;
  headId: string;
  email: string;
  phoneExt: string;
  sortOrder: number;
  isActive: boolean;
  kind: DepartmentKind;
  isStaff: boolean;
  reportsTo: OrgPosition | "";
}

interface Option {
  id: string;
  name: string;
}

interface DepartmentAdminFormProps {
  values: DepartmentAdminValues;
  departments: Option[];
  people: Option[];
}

const initialState: ActionResult = { ok: false, error: "" };

export function DepartmentAdminForm({
  values,
  departments,
  people,
}: DepartmentAdminFormProps) {
  const t = useTranslations("admin.departments");
  const tCommon = useTranslations("common");
  const tPositions = useTranslations("departments.organogram.positions");
  const [state, formAction, pending] = useActionState(saveDepartmentAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-6">
      {values.id ? <input type="hidden" name="departmentId" value={values.id} /> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="name" label={t("fields.name")} required errors={errors?.name}>
          <Input
            name="name"
            defaultValue={values.name}
            required
            {...fieldControlProps("name", errors?.name)}
          />
        </FormField>
        <FormField id="parentId" label={t("fields.parent")} errors={errors?.parentId}>
          <Select id="parentId" name="parentId" defaultValue={values.parentId}>
            <option value="">{t("noParent")}</option>
            {departments
              .filter((department) => department.id !== values.id)
              .map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
          </Select>
        </FormField>
        <FormField
          id="kind"
          label={t("fields.kind")}
          hint={t("kindHint")}
          errors={errors?.kind}
        >
          <Select id="kind" name="kind" defaultValue={values.kind}>
            {DEPARTMENT_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="reportsTo"
          label={t("fields.reportsTo")}
          hint={t("reportsToHint")}
          errors={errors?.reportsTo}
        >
          <Select id="reportsTo" name="reportsTo" defaultValue={values.reportsTo}>
            <option value="">{t("reportsToNone")}</option>
            {ORG_POSITIONS.map((position) => (
              <option key={position} value={position}>
                {tPositions(position)}
              </option>
            ))}
          </Select>
        </FormField>
        <div className="flex items-end">
          <Checkbox
            id="isStaff"
            name="isStaff"
            defaultChecked={values.isStaff}
            label={t("fields.isStaff")}
            description={t("isStaffHint")}
          />
        </div>
        <FormField
          id="headId"
          label={t("fields.head")}
          hint={t("headHint")}
          errors={errors?.headId}
        >
          <Select id="headId" name="headId" defaultValue={values.headId}>
            <option value="">—</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="email" label={t("fields.email")} errors={errors?.email}>
          <Input
            name="email"
            type="email"
            defaultValue={values.email}
            {...fieldControlProps("email", errors?.email)}
          />
        </FormField>
        <FormField id="phoneExt" label={t("fields.phoneExt")} errors={errors?.phoneExt}>
          <Input
            id="phoneExt"
            name="phoneExt"
            defaultValue={values.phoneExt}
            maxLength={10}
          />
        </FormField>
        <FormField
          id="sortOrder"
          label={t("fields.sortOrder")}
          errors={errors?.sortOrder}
        >
          <Input
            id="sortOrder"
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={values.sortOrder}
          />
        </FormField>
      </div>
      <FormField
        id="description"
        label={t("fields.description")}
        errors={errors?.description}
      >
        <Textarea
          id="description"
          name="description"
          defaultValue={values.description}
          maxLength={2000}
        />
      </FormField>
      <Checkbox
        id="isActive"
        name="isActive"
        defaultChecked={values.isActive}
        label={t("fields.isActive")}
        description={t("isActiveHint")}
      />
      <div className="flex justify-end gap-2">
        <Link href="/admin/departments" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
