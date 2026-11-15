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
import type { ActionResult } from "@/lib/actions";
import {
  type UserActionData,
  createUserAction,
  updateUserAction,
} from "@/modules/admin/users/actions";
import { TemporaryPasswordAlert } from "./temporary-password-alert";

export interface UserFormValues {
  id?: string;
  email: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  employeeNo: string;
  departmentId: string;
  locationId: string;
  managerId: string;
  phoneExt: string;
  birthDate: string;
  hireDate: string;
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  roles: string[];
  managedDepartmentId: string;
}

interface Option {
  id: string;
  name: string;
}

interface UserFormProps {
  values: UserFormValues;
  departments: Option[];
  locations: Option[];
  managers: Option[];
  roles: { key: string; name: string; description: string | null }[];
  /** Only holders of admin:roles may change role assignments. */
  canAssignRoles: boolean;
}

const initialState: ActionResult<UserActionData> = { ok: false, error: "" };

export function UserForm({
  values,
  departments,
  locations,
  managers,
  roles,
  canAssignRoles,
}: UserFormProps) {
  const t = useTranslations("admin.users");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const isEdit = Boolean(values.id);
  const [state, formAction, pending] = useActionState(
    isEdit ? updateUserAction : createUserAction,
    initialState,
  );
  const [selectedRoles, setSelectedRoles] = useState<string[]>(values.roles);
  const errors = state.ok ? undefined : state.fieldErrors;

  if (state.ok && !isEdit) {
    return (
      <div className="space-y-4">
        <Alert variant="success">{t("created")}</Alert>
        {state.data.temporaryPassword ? (
          <TemporaryPasswordAlert password={state.data.temporaryPassword} />
        ) : null}
        <div className="flex gap-2">
          <Link href={`/admin/users/${state.data.id}`} className={buttonVariants()}>
            {t("openUser")}
          </Link>
          <Link href="/admin/users" className={buttonVariants({ variant: "secondary" })}>
            {t("backToList")}
          </Link>
        </div>
      </div>
    );
  }

  const toggleRole = (key: string, checked: boolean) =>
    setSelectedRoles((current) =>
      checked ? [...current, key] : current.filter((role) => role !== key),
    );

  return (
    <form action={formAction} className="space-y-8">
      {values.id ? <input type="hidden" name="userId" value={values.id} /> : null}
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <section className="grid gap-4 sm:grid-cols-2">
        <FormField id="email" label={t("fields.email")} required errors={errors?.email}>
          <Input
            name="email"
            type="email"
            defaultValue={values.email}
            required
            disabled={isEdit}
            {...fieldControlProps("email", errors?.email)}
          />
        </FormField>
        <FormField
          id="employeeNo"
          label={t("fields.employeeNo")}
          errors={errors?.employeeNo}
        >
          <Input
            id="employeeNo"
            name="employeeNo"
            defaultValue={values.employeeNo}
            maxLength={30}
          />
        </FormField>
        <FormField
          id="firstName"
          label={t("fields.firstName")}
          required
          errors={errors?.firstName}
        >
          <Input
            name="firstName"
            defaultValue={values.firstName}
            required
            {...fieldControlProps("firstName", errors?.firstName)}
          />
        </FormField>
        <FormField
          id="lastName"
          label={t("fields.lastName")}
          required
          errors={errors?.lastName}
        >
          <Input
            name="lastName"
            defaultValue={values.lastName}
            required
            {...fieldControlProps("lastName", errors?.lastName)}
          />
        </FormField>
        <FormField id="jobTitle" label={t("fields.jobTitle")} errors={errors?.jobTitle}>
          <Input
            id="jobTitle"
            name="jobTitle"
            defaultValue={values.jobTitle}
            maxLength={120}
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
          id="departmentId"
          label={t("fields.department")}
          errors={errors?.departmentId}
        >
          <Select
            id="departmentId"
            name="departmentId"
            defaultValue={values.departmentId}
          >
            <option value="">—</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="locationId"
          label={t("fields.location")}
          errors={errors?.locationId}
        >
          <Select id="locationId" name="locationId" defaultValue={values.locationId}>
            <option value="">—</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="managerId" label={t("fields.manager")} errors={errors?.managerId}>
          <Select id="managerId" name="managerId" defaultValue={values.managerId}>
            <option value="">—</option>
            {managers
              .filter((manager) => manager.id !== values.id)
              .map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name}
                </option>
              ))}
          </Select>
        </FormField>
        {isEdit ? (
          <FormField id="status" label={t("fields.status")} errors={errors?.status}>
            <Select id="status" name="status" defaultValue={values.status}>
              <option value="ACTIVE">{t("status.ACTIVE")}</option>
              <option value="SUSPENDED">{t("status.SUSPENDED")}</option>
              <option value="DEACTIVATED">{t("status.DEACTIVATED")}</option>
            </Select>
          </FormField>
        ) : null}
        <FormField
          id="birthDate"
          label={t("fields.birthDate")}
          errors={errors?.birthDate}
        >
          <Input
            id="birthDate"
            name="birthDate"
            type="date"
            defaultValue={values.birthDate}
          />
        </FormField>
        <FormField id="hireDate" label={t("fields.hireDate")} errors={errors?.hireDate}>
          <Input
            id="hireDate"
            name="hireDate"
            type="date"
            defaultValue={values.hireDate}
          />
        </FormField>
      </section>

      <fieldset className="space-y-3" disabled={!canAssignRoles}>
        <legend className="text-base font-semibold">{t("fields.roles")}</legend>
        {!canAssignRoles ? (
          <p className="text-muted-foreground text-xs">{t("rolesReadOnly")}</p>
        ) : null}
        {errors?.roles ? (
          <p className="text-danger text-xs" role="alert">
            {t("errors.roleRequired")}
          </p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {roles.map((role) => (
            <Checkbox
              key={role.key}
              id={`role-${role.key}`}
              name="roles"
              value={role.key}
              checked={selectedRoles.includes(role.key)}
              onChange={(event) => toggleRole(role.key, event.target.checked)}
              label={tRoles(`${role.key}.name`)}
              description={tRoles(`${role.key}.description`)}
            />
          ))}
        </div>
        {/* Disabled fieldsets don't submit; keep the current roles when read-only. */}
        {!canAssignRoles
          ? selectedRoles.map((role) => (
              <input key={role} type="hidden" name="roles" value={role} />
            ))
          : null}
        {selectedRoles.includes("department_manager") ? (
          <FormField id="managedDepartmentId" label={t("fields.managedDepartment")}>
            <Select
              id="managedDepartmentId"
              name="managedDepartmentId"
              defaultValue={values.managedDepartmentId}
              className="sm:w-80"
            >
              <option value="">{t("sameAsDepartment")}</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
      </fieldset>

      <div className="flex justify-end gap-2">
        <Link href="/admin/users" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : isEdit ? tCommon("save") : t("create")}
        </Button>
      </div>
    </form>
  );
}
