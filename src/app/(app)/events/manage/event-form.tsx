"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { AudienceFields } from "@/components/forms/audience-fields";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveEventAction } from "@/modules/events/actions";
import type { AudienceSelection } from "@/modules/news/audience";

export interface EventFormValues {
  id?: string;
  title: string;
  description: string;
  kind: "MEETING" | "TRAINING" | "SOCIAL" | "CORPORATE" | "OTHER";
  startsAt: string;
  endsAt: string;
  isAllDay: boolean;
  locationText: string;
  locationId: string | null;
  departmentId: string | null;
  groupId?: string | null;
  rsvpEnabled: boolean;
  capacity: string;
  audience: AudienceSelection;
}

interface Option {
  id: string;
  name: string;
}

interface EventFormProps {
  values: EventFormValues;
  departments: Option[];
  /** CdM Pulse communities that can host the event. */
  communities?: Option[];
  locations: Option[];
  roles: { key: string; name: string }[];
  restrictedDepartmentIds: string[] | null;
}

const KINDS = ["MEETING", "TRAINING", "SOCIAL", "CORPORATE", "OTHER"] as const;
const initialState: ActionResult<{ id: string }> = { ok: false, error: "" };

export function EventForm({
  values,
  departments,
  communities = [],
  locations,
  roles,
  restrictedDepartmentIds,
}: EventFormProps) {
  const t = useTranslations("events.form");
  const tKinds = useTranslations("events.kinds");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(saveEventAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;
  const allowedDepartments =
    restrictedDepartmentIds === null
      ? departments
      : departments.filter((department) =>
          restrictedDepartmentIds.includes(department.id),
        );

  return (
    <form action={formAction} className="space-y-8">
      {values.id ? <input type="hidden" name="eventId" value={values.id} /> : null}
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
          id="description"
          label={t("description")}
          required
          errors={errors?.description}
          hint={t("descriptionHint")}
        >
          <Textarea
            name="description"
            defaultValue={values.description}
            required
            className="min-h-40"
            {...fieldControlProps(
              "description",
              errors?.description,
              t("descriptionHint"),
            )}
          />
        </FormField>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <FormField id="kind" label={t("kind")} errors={errors?.kind}>
          <Select id="kind" name="kind" defaultValue={values.kind}>
            {KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {tKinds(kind)}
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
        <FormField id="groupId" label={t("community")} errors={errors?.groupId}>
          <Select id="groupId" name="groupId" defaultValue={values.groupId ?? ""}>
            <option value="">{t("noCommunity")}</option>
            {communities.map((community) => (
              <option key={community.id} value={community.id}>
                {community.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id="startsAt" label={t("startsAt")} required errors={errors?.startsAt}>
          <Input
            name="startsAt"
            type="datetime-local"
            defaultValue={values.startsAt}
            required
            {...fieldControlProps("startsAt", errors?.startsAt)}
          />
        </FormField>
        <FormField id="endsAt" label={t("endsAt")} required errors={errors?.endsAt}>
          <Input
            name="endsAt"
            type="datetime-local"
            defaultValue={values.endsAt}
            required
            {...fieldControlProps("endsAt", errors?.endsAt)}
          />
        </FormField>
        <FormField
          id="locationText"
          label={t("locationText")}
          errors={errors?.locationText}
        >
          <Input
            name="locationText"
            defaultValue={values.locationText}
            maxLength={200}
            {...fieldControlProps("locationText", errors?.locationText)}
          />
        </FormField>
        <FormField id="locationId" label={t("site")} errors={errors?.locationId}>
          <Select
            id="locationId"
            name="locationId"
            defaultValue={values.locationId ?? ""}
          >
            <option value="">{t("noSite")}</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          id="capacity"
          label={t("capacity")}
          errors={errors?.capacity}
          hint={t("capacityHint")}
        >
          <Input
            name="capacity"
            type="number"
            min={1}
            defaultValue={values.capacity}
            {...fieldControlProps("capacity", errors?.capacity, t("capacityHint"))}
          />
        </FormField>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <Checkbox
          id="isAllDay"
          name="isAllDay"
          defaultChecked={values.isAllDay}
          label={t("isAllDay")}
        />
        <Checkbox
          id="rsvpEnabled"
          name="rsvpEnabled"
          defaultChecked={values.rsvpEnabled}
          label={t("rsvpEnabled")}
        />
      </section>

      <AudienceFields
        value={values.audience}
        departments={allowedDepartments}
        locations={locations}
        roles={roles}
        idPrefix="ev"
      />

      <div className="flex justify-end gap-2">
        <Link href="/events/manage" className={buttonVariants({ variant: "ghost" })}>
          {tCommon("cancel")}
        </Link>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : values.id ? tCommon("save") : t("createDraft")}
        </Button>
      </div>
    </form>
  );
}
