"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/media";
import { VideoConversionFailure, convertToWebm } from "@/lib/video-to-webm";
import { uploadMediaAction } from "@/modules/media/actions";
import type { MediaPurpose } from "@/modules/media/service";

export interface MediaValue {
  id: string;
  kind: string;
}

interface MediaFieldProps {
  /** Hidden input that carries the uploaded asset id to the parent form. */
  name: string;
  purpose: MediaPurpose;
  label: string;
  allowVideo?: boolean;
  defaultValue?: MediaValue | null;
}

/**
 * Picks an image or video, converts video to WebM in the browser when needed,
 * uploads it straight away (the server stores images as WebP) and keeps the
 * new asset id in a hidden input for the surrounding form.
 */
export function MediaField({
  name,
  purpose,
  label,
  allowVideo = false,
  defaultValue = null,
}: MediaFieldProps) {
  const t = useTranslations("media");
  const inputId = useId();
  const [value, setValue] = useState<MediaValue | null>(defaultValue);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, startUpload] = useTransition();
  const busy = uploading || progress !== null;

  const handleFile = async (picked: File) => {
    setError("");
    let file = picked;
    if (picked.type.startsWith("video/")) {
      if (!allowVideo) return setError(t("errors.type"));
      try {
        setProgress(0);
        file = await convertToWebm(picked, setProgress);
      } catch (failure: unknown) {
        const code = failure instanceof VideoConversionFailure ? failure.code : "failed";
        return setError(t(`convert.${code}`));
      } finally {
        setProgress(null);
      }
    }
    const formData = new FormData();
    formData.set("purpose", purpose);
    formData.set("file", file);
    startUpload(async () => {
      const result = await uploadMediaAction(formData);
      if (result.ok) setValue(result.data);
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-2">
      <input type="hidden" name={name} value={value?.id ?? ""} />
      <span className="block text-sm font-medium">{label}</span>
      {value ? (
        <div className="border-border overflow-hidden rounded-lg border">
          {value.kind === "video" ? (
            <video
              src={mediaUrl(value.id)}
              controls
              muted
              className="max-h-64 w-full bg-black"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
            <img
              src={mediaUrl(value.id)}
              alt=""
              className="max-h-64 w-full object-cover"
            />
          )}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className="border-border bg-surface hover:bg-surface-muted inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium"
        >
          <ImagePlus className="size-4" aria-hidden="true" />
          {progress !== null
            ? t("converting", { percent: Math.round(progress * 100) })
            : uploading
              ? t("uploading")
              : value
                ? t("replace")
                : t("choose")}
        </label>
        <input
          id={inputId}
          type="file"
          className="sr-only"
          disabled={busy}
          accept={allowVideo ? "image/*,video/*" : "image/*"}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void handleFile(file);
          }}
        />
        {value ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setValue(null)}>
            <Trash2 aria-hidden="true" />
            {t("remove")}
          </Button>
        ) : null}
      </div>
      <p className="text-muted-foreground text-xs">
        {allowVideo ? t("hintWithVideo") : t("hint")}
      </p>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
