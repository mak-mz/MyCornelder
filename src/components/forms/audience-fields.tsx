"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import type { AudienceMode, AudienceSelection } from "@/modules/news/audience";

interface Option {
  id: string;
  name: string;
}

interface AudienceFieldsProps {
  value: AudienceSelection;
  departments: Option[];
  locations: Option[];
  roles: { key: string; name: string }[];
  /** `false` hides the location option (relation has no location column). */
  withLocation?: boolean;
  idPrefix?: string;
}

/** Shared audience selector: mode + the matching multi-choice list. */
export function AudienceFields({
  value,
  departments,
  locations,
  roles,
  withLocation = true,
  idPrefix = "aud",
}: AudienceFieldsProps) {
  const t = useTranslations("audience");
  const tRoles = useTranslations("roles");
  const [mode, setMode] = useState<AudienceMode>(value.mode);

  return (
    <section className="space-y-3">
      <h2 id={`${idPrefix}-title`} className="text-base font-semibold">
        {t("title")}
      </h2>
      <Select
        id="audienceMode"
        name="audienceMode"
        aria-labelledby={`${idPrefix}-title`}
        value={mode}
        onChange={(event) => setMode(event.target.value as AudienceMode)}
        className="sm:w-72"
      >
        <option value="all">{t("all")}</option>
        <option value="department">{t("department")}</option>
        {withLocation ? <option value="location">{t("location")}</option> : null}
        <option value="role">{t("role")}</option>
      </Select>
      {mode === "department" ? (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="text-muted-foreground mb-1 text-xs">
            {t("pickDepartments")}
          </legend>
          {departments.map((department) => (
            <Checkbox
              key={department.id}
              id={`${idPrefix}-dep-${department.id}`}
              name="audienceDepartmentIds"
              value={department.id}
              defaultChecked={value.departmentIds.includes(department.id)}
              label={department.name}
            />
          ))}
        </fieldset>
      ) : null}
      {mode === "location" && withLocation ? (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="text-muted-foreground mb-1 text-xs">
            {t("pickLocations")}
          </legend>
          {locations.map((location) => (
            <Checkbox
              key={location.id}
              id={`${idPrefix}-loc-${location.id}`}
              name="audienceLocationIds"
              value={location.id}
              defaultChecked={value.locationIds.includes(location.id)}
              label={location.name}
            />
          ))}
        </fieldset>
      ) : null}
      {mode === "role" ? (
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="text-muted-foreground mb-1 text-xs">{t("pickRoles")}</legend>
          {roles.map((role) => (
            <Checkbox
              key={role.key}
              id={`${idPrefix}-role-${role.key}`}
              name="audienceRoleKeys"
              value={role.key}
              defaultChecked={value.roleKeys.includes(role.key)}
              label={tRoles(`${role.key}.name`)}
            />
          ))}
        </fieldset>
      ) : null}
    </section>
  );
}
