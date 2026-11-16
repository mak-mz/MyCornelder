"use client";

import { Award } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { ActionResult } from "@/lib/actions";
import { createPostAction } from "@/modules/pulse/actions";
import { type ComposerPostKind, POST_BODY_MAX } from "@/modules/pulse/constants";
import { MediaPicker, type PickedMedia } from "./media-picker";
import { MentionTextarea } from "./mention-textarea";

export interface ComposerGroup {
  id: string;
  name: string;
  isAdmin: boolean;
}

interface ComposerProps {
  author: { displayName: string; photoUrl: string | null };
  groups: ComposerGroup[];
  canAnnounce: boolean;
  /** Fixed audience (inside a community page); otherwise the author picks. */
  fixedGroupId?: string;
  showRecognitionLink?: boolean;
}

const INITIAL: ActionResult<{ id: string }> = { ok: false, error: "" };

/** "O que gostaria de partilhar com os colegas?" — text, photos, video and more. */
export function Composer({
  author,
  groups,
  canAnnounce,
  fixedGroupId,
  showRecognitionLink = true,
}: ComposerProps) {
  const t = useTranslations("pulse.composer");
  const audienceId = useId();
  const kindId = useId();
  const [media, setMedia] = useState<PickedMedia[]>([]);
  const [mediaError, setMediaError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [groupId, setGroupId] = useState(fixedGroupId ?? "");
  const [kind, setKind] = useState<ComposerPostKind>("POST");
  // Reset the form inside the submit handler (not in an effect) after success.
  const [state, formAction, pending] = useActionState(
    async (previous: ActionResult<{ id: string }>, formData: FormData) => {
      const result = await createPostAction(previous, formData);
      if (result.ok) {
        setMedia([]);
        setKind("POST");
        setResetKey((key) => key + 1);
      }
      return result;
    },
    INITIAL,
  );

  const isGroupAdmin = groups.some((group) => group.id === groupId && group.isAdmin);
  const mayAnnounce = groupId ? isGroupAdmin || canAnnounce : canAnnounce;

  return (
    <form
      onSubmit={(event) => {
        // Not `action={...}`: React would reset the fields after every
        // submission, failed ones included, losing what was typed.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="border-border bg-surface space-y-3 rounded-lg border p-4"
      aria-label={t("label")}
    >
      <div className="flex gap-3">
        <Avatar name={author.displayName} src={author.photoUrl} size="md" />
        <div className="min-w-0 flex-1">
          <MentionTextarea
            name="body"
            label={t("label")}
            placeholder={t("placeholder")}
            maxLength={POST_BODY_MAX}
            key={resetKey}
          />
        </div>
      </div>

      {media.map((item) => (
        <input key={item.id} type="hidden" name="mediaIds" value={item.id} />
      ))}
      {fixedGroupId ? <input type="hidden" name="groupId" value={fixedGroupId} /> : null}

      <MediaPicker
        value={media}
        onChange={setMedia}
        onError={setMediaError}
        onBusyChange={setUploading}
      />

      <div className="border-border flex flex-wrap items-center gap-2 border-t pt-3">
        <div className="flex min-w-0 flex-[1_1_18rem] gap-2">
          {fixedGroupId ? null : (
            <div className="min-w-0 flex-1">
              <label htmlFor={audienceId} className="sr-only">
                {t("audience")}
              </label>
              <Select
                id={audienceId}
                name="groupId"
                value={groupId}
                onChange={(event) => setGroupId(event.target.value)}
                className="h-9"
              >
                <option value="">{t("everyone")}</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <label htmlFor={kindId} className="sr-only">
              {t("kind")}
            </label>
            <Select
              id={kindId}
              name="kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as ComposerPostKind)}
              className="h-9"
            >
              <option value="POST">{t("kinds.POST")}</option>
              <option value="QUESTION">{t("kinds.QUESTION")}</option>
              {mayAnnounce ? (
                <option value="ANNOUNCEMENT">{t("kinds.ANNOUNCEMENT")}</option>
              ) : null}
            </Select>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
          {showRecognitionLink ? (
            <Link
              href="/recognition"
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm font-medium"
            >
              <Award className="size-4" aria-hidden="true" />
              {t("recognition")}
            </Link>
          ) : null}
          <Button type="submit" disabled={pending || uploading}>
            {pending ? t("publishing") : t("publish")}
          </Button>
        </div>
      </div>

      {mediaError ? <Alert variant="danger">{mediaError}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok ? (
        <p role="status" className="text-success text-sm">
          {t("published")}
        </p>
      ) : null}
    </form>
  );
}
