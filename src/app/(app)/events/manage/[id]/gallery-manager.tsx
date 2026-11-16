"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { mediaUrl } from "@/lib/media";
import {
  addGalleryPhotosAction,
  removeGalleryPhotoAction,
} from "@/modules/events/actions";
import { uploadMediaAction } from "@/modules/media/actions";
import { MAX_GALLERY_PHOTOS } from "@/modules/events/schemas";

interface GalleryManagerProps {
  eventId: string;
  photos: { id: string }[];
}

/** Organisers add photos of the event after it took place (stored as WebP). */
export function GalleryManager({ eventId, photos }: GalleryManagerProps) {
  const t = useTranslations("events.gallery");
  const inputId = useId();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const room = MAX_GALLERY_PHOTOS - photos.length;

  const upload = (files: File[]) => {
    setError("");
    if (room <= 0) return setError(t("full", { max: MAX_GALLERY_PHOTOS }));
    startTransition(async () => {
      const ids: string[] = [];
      for (const file of files.slice(0, Math.min(room, 10))) {
        const formData = new FormData();
        formData.set("purpose", "eventGallery");
        formData.set("file", file);
        const result = await uploadMediaAction(formData);
        if (!result.ok) {
          setError(result.error);
          continue;
        }
        ids.push(result.data.id);
      }
      if (ids.length === 0) return;
      const saved = await addGalleryPhotosAction(eventId, ids);
      if (!saved.ok) setError(saved.error);
    });
  };

  const remove = (assetId: string) =>
    startTransition(async () => {
      setError("");
      const result = await removeGalleryPhotoAction(eventId, assetId);
      if (!result.ok) setError(result.error);
    });

  return (
    <div className="space-y-3">
      {photos.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((photo) => (
            <li
              key={photo.id}
              className="border-border relative aspect-square overflow-hidden rounded-md border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
              <img src={mediaUrl(photo.id)} alt="" className="size-full object-cover" />
              <button
                type="button"
                disabled={pending}
                onClick={() => remove(photo.id)}
                aria-label={t("remove")}
                className="bg-surface/90 text-danger absolute top-1 right-1 inline-flex size-7 items-center justify-center rounded-full border"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">{t("empty")}</p>
      )}
      <label
        htmlFor={inputId}
        aria-disabled={pending || room <= 0}
        className="border-border hover:bg-surface-muted inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
      >
        <ImagePlus className="size-4" aria-hidden="true" />
        {pending ? t("uploading") : t("add")}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        disabled={pending || room <= 0}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length > 0) upload(files);
        }}
      />
      <p className="text-muted-foreground text-xs">
        {t("count", { count: photos.length, max: MAX_GALLERY_PHOTOS })}
      </p>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
