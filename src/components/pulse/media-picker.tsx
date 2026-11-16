"use client";

import { ImagePlus, Video, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { mediaUrl } from "@/lib/media";
import { VideoConversionFailure, convertToWebm } from "@/lib/video-to-webm";
import { uploadMediaAction } from "@/modules/media/actions";
import { MAX_POST_MEDIA, MAX_POST_VIDEOS } from "@/modules/pulse/constants";

export interface PickedMedia {
  id: string;
  kind: "image" | "video" | "pdf";
}

interface MediaPickerProps {
  value: PickedMedia[];
  onChange: (next: PickedMedia[]) => void;
  onError: (message: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Adds photos and (one) short video to a post. Video is converted to WebM in
 * the browser and images to WebP on the server, which keeps uploads under the
 * 4 MB limit and the feed light on mobile data.
 */
export function MediaPicker({
  value,
  onChange,
  onError,
  onBusyChange,
}: MediaPickerProps) {
  const t = useTranslations("pulse.composer");
  const tm = useTranslations("media");
  const photoId = useId();
  const videoId = useId();
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, startUpload] = useTransition();
  const busy = uploading || progress !== null;
  const videos = value.filter((item) => item.kind === "video").length;
  const full = value.length >= MAX_POST_MEDIA;

  const upload = async (picked: File, isVideo: boolean): Promise<PickedMedia | null> => {
    let file = picked;
    if (isVideo) {
      try {
        setProgress(0);
        onBusyChange?.(true);
        file = await convertToWebm(picked, setProgress);
      } catch (failure: unknown) {
        const code = failure instanceof VideoConversionFailure ? failure.code : "failed";
        onError(tm(`convert.${code}`));
        return null;
      } finally {
        setProgress(null);
      }
    }
    const formData = new FormData();
    formData.set("purpose", "pulse");
    formData.set("file", file);
    const result = await uploadMediaAction(formData);
    if (!result.ok) {
      onError(result.error);
      return null;
    }
    return result.data;
  };

  const handleFiles = (files: File[], isVideo: boolean) => {
    onError("");
    const room = MAX_POST_MEDIA - value.length;
    if (room <= 0) return onError(t("tooMany", { max: MAX_POST_MEDIA }));
    if (isVideo && videos >= MAX_POST_VIDEOS) return onError(t("oneVideo"));
    const chosen = files.slice(0, isVideo ? 1 : room);
    onBusyChange?.(true);
    startUpload(async () => {
      const added: PickedMedia[] = [];
      for (const file of chosen) {
        const saved = await upload(file, isVideo);
        if (saved) added.push(saved);
      }
      onChange([...value, ...added]);
      onBusyChange?.(false);
    });
  };

  return (
    <div className="space-y-2">
      {value.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {value.map((item) => (
            <li
              key={item.id}
              className="border-border relative aspect-square overflow-hidden rounded-md border"
            >
              {item.kind === "video" ? (
                <video
                  src={mediaUrl(item.id)}
                  muted
                  className="size-full bg-black object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
                <img src={mediaUrl(item.id)} alt="" className="size-full object-cover" />
              )}
              <button
                type="button"
                onClick={() => onChange(value.filter((other) => other.id !== item.id))}
                className="bg-surface/90 text-foreground absolute top-1 right-1 inline-flex size-6 items-center justify-center rounded-full border"
                aria-label={t("removeMedia")}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        <label
          htmlFor={photoId}
          aria-disabled={busy || full}
          className="text-muted-foreground hover:bg-surface-muted hover:text-foreground inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-medium aria-disabled:pointer-events-none aria-disabled:opacity-50"
        >
          <ImagePlus className="size-4" aria-hidden="true" />
          {t("photo")}
        </label>
        <input
          id={photoId}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={busy || full}
          onChange={(event) => {
            const files = [...(event.currentTarget.files ?? [])];
            event.currentTarget.value = "";
            if (files.length) handleFiles(files, false);
          }}
        />
        <label
          htmlFor={videoId}
          aria-disabled={busy || full || videos >= MAX_POST_VIDEOS}
          className="text-muted-foreground hover:bg-surface-muted hover:text-foreground inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm font-medium aria-disabled:pointer-events-none aria-disabled:opacity-50"
        >
          <Video className="size-4" aria-hidden="true" />
          {t("video")}
        </label>
        <input
          id={videoId}
          type="file"
          accept="video/*"
          className="sr-only"
          disabled={busy || full || videos >= MAX_POST_VIDEOS}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) handleFiles([file], true);
          }}
        />
        {busy ? (
          <span className="text-muted-foreground text-xs" role="status">
            {progress !== null
              ? tm("converting", { percent: Math.round(progress * 100) })
              : tm("uploading")}
          </span>
        ) : null}
      </div>
    </div>
  );
}
