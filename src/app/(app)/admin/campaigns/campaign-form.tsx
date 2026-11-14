"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { type MediaValue, MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveCampaignAction } from "@/modules/campaigns/actions";
import { CAMPAIGN_FREQUENCIES } from "@/modules/campaigns/schemas";

const initialState: ActionResult = { ok: false, error: "" };

export interface CampaignFormValues {
  id?: string;
  title: string;
  body: string;
  media: MediaValue | null;
  ctaLabel: string;
  ctaUrl: string;
  startsAt: string;
  endsAt: string;
  frequency: string;
  isActive: boolean;
}

export function CampaignForm({ values }: { values: CampaignFormValues }) {
  const t = useTranslations("admin.campaigns");
  const [state, formAction, pending] = useActionState(saveCampaignAction, initialState);
  const errors = state.ok ? undefined : state.fieldErrors;
  const fieldError = (name: string) =>
    errors?.[name]?.map((code) => (t.has(`errors.${code}`) ? t(`errors.${code}`) : code));

  return (
    <form action={formAction} className="space-y-4" key={values.id ?? "new"}>
      {values.id ? <input type="hidden" name="campaignId" value={values.id} /> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField
        id="campaign-title"
        label={t("fields.title")}
        required
        errors={fieldError("title")}
      >
        <Input
          name="title"
          defaultValue={values.title}
          maxLength={120}
          required
          {...fieldControlProps("campaign-title", errors?.title)}
        />
      </FormField>
      <FormField id="campaign-body" label={t("fields.body")} errors={fieldError("body")}>
        <Textarea
          id="campaign-body"
          name="body"
          defaultValue={values.body}
          maxLength={1000}
          rows={4}
        />
      </FormField>
      <MediaField
        name="mediaId"
        purpose="campaign"
        label={t("fields.media")}
        allowVideo
        defaultValue={values.media}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="campaign-cta-label"
          label={t("fields.ctaLabel")}
          errors={fieldError("ctaLabel")}
        >
          <Input
            id="campaign-cta-label"
            name="ctaLabel"
            defaultValue={values.ctaLabel}
            maxLength={40}
          />
        </FormField>
        <FormField
          id="campaign-cta-url"
          label={t("fields.ctaUrl")}
          errors={fieldError("ctaUrl")}
        >
          <Input
            name="ctaUrl"
            defaultValue={values.ctaUrl}
            placeholder="https://… / /news"
            {...fieldControlProps("campaign-cta-url", errors?.ctaUrl)}
          />
        </FormField>
        <FormField
          id="campaign-starts"
          label={t("fields.startsAt")}
          required
          errors={fieldError("startsAt")}
        >
          <Input
            name="startsAt"
            type="datetime-local"
            defaultValue={values.startsAt}
            required
            {...fieldControlProps("campaign-starts", errors?.startsAt)}
          />
        </FormField>
        <FormField
          id="campaign-ends"
          label={t("fields.endsAt")}
          errors={fieldError("endsAt")}
        >
          <Input
            name="endsAt"
            type="datetime-local"
            defaultValue={values.endsAt}
            {...fieldControlProps("campaign-ends", errors?.endsAt)}
          />
        </FormField>
      </div>
      <FormField id="campaign-frequency" label={t("fields.frequency")}>
        <Select id="campaign-frequency" name="frequency" defaultValue={values.frequency}>
          {CAMPAIGN_FREQUENCIES.map((frequency) => (
            <option key={frequency} value={frequency}>
              {t(`frequencies.${frequency}`)}
            </option>
          ))}
        </Select>
      </FormField>
      <Checkbox
        id="campaign-active"
        name="isActive"
        defaultChecked={values.isActive}
        label={t("fields.isActive")}
      />
      <Button type="submit" disabled={pending} aria-busy={pending}>
        {values.id ? t("update") : t("create")}
      </Button>
    </form>
  );
}
