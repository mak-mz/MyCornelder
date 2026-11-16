"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { mediaUrl } from "@/lib/media";

export interface ViewerPhoto {
  id: string;
  width: number | null;
  height: number | null;
}

interface PhotoViewerProps {
  photos: ViewerPhoto[];
  /** Index of the photo on screen, or null when the viewer is closed. */
  index: number | null;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

const NAV_BUTTON =
  "absolute top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white";

/**
 * Full-screen photo viewer on the same page. A native <dialog> gives focus
 * trapping and Escape, and returns focus to the clicked photo on close; the
 * page behind never scrolls, so closing leaves the reader where they were.
 */
export function PhotoViewer({ photos, index, onIndexChange, onClose }: PhotoViewerProps) {
  const t = useTranslations("pulse.post");
  const ref = useRef<HTMLDialogElement>(null);
  const open = index !== null;
  const count = photos.length;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Keep the page behind still while the viewer is open.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  const current = index === null ? null : photos[index];
  const go = (step: number) => {
    if (index === null || count < 2) return;
    onIndexChange((index + step + count) % count);
  };
  const closeOnBackdrop = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={t("photoViewer")}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") go(-1);
        if (event.key === "ArrowRight") go(1);
      }}
      onClick={closeOnBackdrop}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 text-white backdrop:bg-black/90"
    >
      {current && index !== null ? (
        <div
          className="flex h-full w-full items-center justify-center p-4 pt-16 sm:p-16"
          onClick={closeOnBackdrop}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
          <img
            key={current.id}
            src={mediaUrl(current.id)}
            alt={t("photoCount", { current: index + 1, total: count })}
            width={current.width ?? undefined}
            height={current.height ?? undefined}
            className="h-auto max-h-full w-auto max-w-full object-contain"
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={onClose}
        autoFocus
        className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X className="size-4" aria-hidden="true" />
        {t("closePhoto")}
      </button>

      {count > 1 && index !== null ? (
        <>
          <p className="absolute top-5 right-4 text-sm text-white/80" aria-live="polite">
            {t("photoCount", { current: index + 1, total: count })}
          </p>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label={t("previousPhoto")}
            className={`${NAV_BUTTON} left-3`}
          >
            <ChevronLeft className="size-6" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label={t("nextPhoto")}
            className={`${NAV_BUTTON} right-3`}
          >
            <ChevronRight className="size-6" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </dialog>
  );
}
