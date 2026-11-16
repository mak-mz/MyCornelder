"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition, useActionState } from "react";
import { MediaField } from "@/components/media/media-field";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { createGroupAction, updateGroupAction } from "@/modules/pulse/groups-actions";
import { GROUP_DESCRIPTION_MAX, GROUP_NAME_MAX } from "@/modules/pulse/schemas";

interface GroupFormProps {
  /** Present when editing an existing community. */
  group?: {
    id: string;
    name: string;
    description: string;
    visibility: "PUBLIC" | "PRIVATE";
    coverId: string | null;
  };
}

type Result = ActionResult<{ slug: string } | undefined>;
const INITIAL: Result = { ok: false, error: "" };

/** Create or edit a community: name, description, visibility, cover. */
export function GroupForm({ group }: GroupFormProps) {
  const t = useTranslations("pulse.groupForm");
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    async (previous: Result, formData: FormData): Promise<Result> => {
      const result = group
        ? await updateGroupAction(previous as ActionResult, formData)
        : await createGroupAction(previous as ActionResult<{ slug: string }>, formData);
      if (result.ok && result.data?.slug)
        router.push(`/pulse/communities/${result.data.slug}`);
      return result;
    },
    INITIAL,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form
      className="border-border bg-surface space-y-5 rounded-lg border p-5"
      onSubmit={(event) => {
        // Not `action={...}`: React would clear the fields after a failed save.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      {group ? <input type="hidden" name="groupId" value={group.id} /> : null}
      <FormField id="group-name" label={t("name")} errors={errors?.name} required>
        <Input
          id="group-name"
          name="name"
          required
          minLength={3}
          maxLength={GROUP_NAME_MAX}
          defaultValue={group?.name}
        />
      </FormField>
      <FormField
        id="group-description"
        label={t("description")}
        errors={errors?.description}
      >
        <Textarea
          id="group-description"
          name="description"
          rows={3}
          maxLength={GROUP_DESCRIPTION_MAX}
          defaultValue={group?.description}
        />
      </FormField>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("visibility")}</legend>
        {(["PUBLIC", "PRIVATE"] as const).map((value) => (
          <label key={value} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="visibility"
              value={value}
              defaultChecked={(group?.visibility ?? "PUBLIC") === value}
              className="accent-primary mt-1"
            />
            <span>
              <span className="font-medium">{t(`visibilities.${value}`)}</span>
              <span className="text-muted-foreground block">
                {t(`visibilityHints.${value}`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <MediaField
        name="coverId"
        purpose="pulse"
        label={t("cover")}
        defaultValue={group?.coverId ? { id: group.coverId, kind: "image" } : null}
      />
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok && group ? (
        <p role="status" className="text-success text-sm">
          {t("saved")}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {group ? t("save") : t("create")}
        </Button>
      </div>
    </form>
  );
}
