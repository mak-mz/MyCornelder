"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { updateOwnProfileAction } from "@/modules/directory/actions";
import type { OwnProfile } from "@/modules/directory/queries";

interface ProfileFormProps {
  profile: OwnProfile;
}

const initialState: ActionResult = { ok: false, error: "" };

export function ProfileForm({ profile }: ProfileFormProps) {
  const t = useTranslations("profile");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(
    updateOwnProfileAction,
    initialState,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form action={formAction} className="space-y-6">
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}

      <section className="space-y-4">
        <h2 className="text-base font-semibold">{t("sections.contact")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="phoneExt" label={t("fields.phoneExt")} errors={errors?.phoneExt}>
            <Input
              name="phoneExt"
              defaultValue={profile.phoneExt ?? ""}
              inputMode="numeric"
              {...fieldControlProps("phoneExt", errors?.phoneExt)}
            />
          </FormField>
          <FormField
            id="mobilePhone"
            label={t("fields.mobilePhone")}
            errors={errors?.mobilePhone}
          >
            <Input
              name="mobilePhone"
              defaultValue={profile.mobilePhone ?? ""}
              inputMode="tel"
              autoComplete="tel"
              {...fieldControlProps("mobilePhone", errors?.mobilePhone)}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">{t("sections.about")}</h2>
        <FormField
          id="bio"
          label={t("fields.bio")}
          errors={errors?.bio}
          hint={t("hints.bio")}
        >
          <Textarea
            name="bio"
            defaultValue={profile.bio ?? ""}
            maxLength={1000}
            {...fieldControlProps("bio", errors?.bio, t("hints.bio"))}
          />
        </FormField>
        <FormField
          id="skills"
          label={t("fields.skills")}
          errors={errors?.skills}
          hint={t("hints.skills")}
        >
          <Input
            name="skills"
            defaultValue={profile.skills.join(", ")}
            {...fieldControlProps("skills", errors?.skills, t("hints.skills"))}
          />
        </FormField>
        <FormField
          id="interests"
          label={t("fields.interests")}
          errors={errors?.interests}
          hint={t("hints.interests")}
        >
          <Input
            name="interests"
            defaultValue={profile.interests.join(", ")}
            {...fieldControlProps("interests", errors?.interests, t("hints.interests"))}
          />
        </FormField>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("sections.privacy")}</h2>
        <p className="text-muted-foreground text-sm">{t("privacyHint")}</p>
        <Checkbox
          id="showBirthday"
          name="showBirthday"
          defaultChecked={profile.showBirthday}
          label={t("fields.showBirthday")}
        />
        <Checkbox
          id="showMobilePhone"
          name="showMobilePhone"
          defaultChecked={profile.showMobilePhone}
          label={t("fields.showMobilePhone")}
        />
        <Checkbox
          id="showHireDate"
          name="showHireDate"
          defaultChecked={profile.showHireDate}
          label={t("fields.showHireDate")}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-base font-semibold">{t("sections.preferences")}</h2>
        <FormField id="locale" label={t("fields.locale")} errors={errors?.locale}>
          <Select
            id="locale"
            name="locale"
            defaultValue={profile.locale}
            className="sm:w-60"
          >
            <option value="pt">Português</option>
            <option value="en">English</option>
          </Select>
        </FormField>
      </section>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? tCommon("loading") : tCommon("save")}
        </Button>
      </div>
    </form>
  );
}
