"use client";

import { Camera, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { removePhotoAction, uploadPhotoAction } from "@/modules/photos/actions";
import { PhotoCropper } from "./photo-cropper";

const initialState: ActionResult = { ok: false, error: "" };
const CROPPABLE_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface PhotoUploaderProps {
  userId: string;
  displayName: string;
  photoUrl: string | null;
}

/**
 * Choose, replace or remove a profile photo. A picked image opens the cropper
 * so the face is centred; the cropped square is uploaded on "Guardar".
 */
export function PhotoUploader({ userId, displayName, photoUrl }: PhotoUploaderProps) {
  const t = useTranslations("photo");
  const [picked, setPicked] = useState<File | null>(null);
  const [state, formAction, uploading] = useActionState(
    uploadPhotoAction.bind(null, userId),
    initialState,
  );
  const [removing, startRemove] = useTransition();
  const [removeError, setRemoveError] = useState("");
  const busy = uploading || removing;
  const error = (!state.ok && state.error) || removeError;

  const upload = (file: Blob, name: string) => {
    const formData = new FormData();
    formData.set("photo", new File([file], name, { type: file.type }));
    startTransition(() => formAction(formData));
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar name={displayName} src={photoUrl} size="2xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <label
            className={cn(
              "border-border bg-surface hover:bg-surface-muted focus-within:outline-ring inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium focus-within:outline-2",
              busy && "pointer-events-none opacity-60",
            )}
          >
            <Camera className="size-4" aria-hidden="true" />
            {uploading ? t("uploading") : photoUrl ? t("replace") : t("choose")}
            <input
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                // Unsupported files go straight to the server, which explains why.
                if (CROPPABLE_TYPES.includes(file.type)) setPicked(file);
                else upload(file, file.name);
              }}
            />
          </label>
          {photoUrl ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                startRemove(async () => {
                  const result = await removePhotoAction(userId);
                  setRemoveError(result.ok ? "" : result.error);
                })
              }
            >
              <Trash2 aria-hidden="true" />
              {t("remove")}
            </Button>
          ) : null}
        </div>
        <p className="text-muted-foreground text-xs">{t("hint")}</p>
        {error ? <Alert variant="danger">{error}</Alert> : null}
      </div>
      {picked ? (
        <PhotoCropper
          file={picked}
          onCancel={() => setPicked(null)}
          onConfirm={(cropped) => {
            setPicked(null);
            upload(cropped, "foto.webp");
          }}
        />
      ) : null}
    </div>
  );
}
