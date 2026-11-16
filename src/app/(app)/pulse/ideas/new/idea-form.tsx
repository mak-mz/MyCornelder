"use client";

import { FileText, Paperclip, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  type FormEvent,
  startTransition,
  useActionState,
  useId,
  useState,
  useTransition,
} from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { mediaUrl } from "@/lib/media";
import {
  IDEA_CATEGORIES,
  IDEA_DESCRIPTION_MAX,
  IDEA_TITLE_MAX,
  MAX_IDEA_ATTACHMENTS,
} from "@/modules/ideas/access";
import { submitIdeaAction } from "@/modules/ideas/actions";
import { uploadMediaAction } from "@/modules/media/actions";

type Result = ActionResult<{ id: string; reference: string }>;
const initialState: Result = { ok: false, error: "" };

interface Attachment {
  id: string;
  kind: string;
}

/** Submit an idea; anonymous ideas cannot carry attachments (see ideas/access). */
export function IdeaForm() {
  const t = useTranslations("pulse.ideas.form");
  const tc = useTranslations("pulse.ideas.categories");
  const fileId = useId();
  const [state, formAction, pending] = useActionState(submitIdeaAction, initialState);
  const [anonymous, setAnonymous] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [uploadError, setUploadError] = useState("");
  const [uploading, startUpload] = useTransition();
  const errors = state.ok ? undefined : state.fieldErrors;

  if (state.ok) {
    return (
      <Alert variant="success">
        <p>{t("sent", { reference: state.data.reference })}</p>
        <p className="mt-2 flex flex-wrap gap-3">
          <Link href={`/pulse/ideas/${state.data.id}`} className="underline">
            {t("open")}
          </Link>
          <Link href="/pulse/ideas" className="underline">
            {t("back")}
          </Link>
        </p>
        {anonymous ? <p className="mt-2 text-xs">{t("anonymousSaved")}</p> : null}
      </Alert>
    );
  }

  const upload = (files: File[]) => {
    setUploadError("");
    const room = MAX_IDEA_ATTACHMENTS - attachments.length;
    if (room <= 0) return setUploadError(t("tooMany", { max: MAX_IDEA_ATTACHMENTS }));
    startUpload(async () => {
      const added: Attachment[] = [];
      for (const file of files.slice(0, room)) {
        const data = new FormData();
        data.set("purpose", "idea");
        data.set("file", file);
        const result = await uploadMediaAction(data);
        if (result.ok) added.push(result.data);
        else setUploadError(result.error);
      }
      setAttachments((current) => [...current, ...added]);
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set(
      "attachmentIds",
      JSON.stringify(anonymous ? [] : attachments.map((item) => item.id)),
    );
    startTransition(() => formAction(data));
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <FormField id="title" label={t("title")} required errors={errors?.title}>
        <Input
          name="title"
          required
          minLength={5}
          maxLength={IDEA_TITLE_MAX}
          placeholder={t("titlePlaceholder")}
          {...fieldControlProps("title", errors?.title)}
        />
      </FormField>
      <FormField id="category" label={t("category")} errors={errors?.category}>
        <Select id="category" name="category" defaultValue="GENERAL">
          {IDEA_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {tc(category)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        id="description"
        label={t("description")}
        required
        errors={errors?.description}
      >
        <Textarea
          name="description"
          required
          minLength={20}
          maxLength={IDEA_DESCRIPTION_MAX}
          className="min-h-36"
          placeholder={t("descriptionPlaceholder")}
          {...fieldControlProps("description", errors?.description, t("descriptionHint"))}
        />
      </FormField>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="isAnonymous"
          className="accent-primary mt-0.5 size-4"
          checked={anonymous}
          onChange={(event) => setAnonymous(event.target.checked)}
        />
        <span>
          <span className="font-medium">{t("anonymous")}</span>
          <span className="text-muted-foreground block text-xs">
            {t("anonymousHint")}
          </span>
        </span>
      </label>

      {anonymous ? null : (
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("attachments")}</p>
          {attachments.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {attachments.map((item) => (
                <li
                  key={item.id}
                  className="border-border relative size-20 overflow-hidden rounded-md border"
                >
                  {item.kind === "pdf" ? (
                    <span className="bg-surface-muted flex size-full items-center justify-center">
                      <FileText className="size-6" aria-label="PDF" />
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
                    <img
                      src={mediaUrl(item.id)}
                      alt=""
                      className="size-full object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((current) =>
                        current.filter((other) => other.id !== item.id),
                      )
                    }
                    aria-label={t("removeAttachment")}
                    className="bg-surface/90 absolute top-1 right-1 inline-flex size-6 items-center justify-center rounded-full border"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <label
            htmlFor={fileId}
            className="border-border hover:bg-surface-muted inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
          >
            <Paperclip className="size-4" aria-hidden="true" />
            {uploading ? t("uploading") : t("addAttachment")}
          </label>
          <input
            id={fileId}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="sr-only"
            disabled={uploading}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length > 0) upload(files);
            }}
          />
          <p className="text-muted-foreground text-xs">
            {t("attachmentsHint", { max: MAX_IDEA_ATTACHMENTS })}
          </p>
          {uploadError ? <Alert variant="danger">{uploadError}</Alert> : null}
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="submit"
          variant="accent"
          disabled={pending || uploading}
          aria-busy={pending}
        >
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
