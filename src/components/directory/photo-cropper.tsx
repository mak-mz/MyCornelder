"use client";

import { ZoomIn } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";

/** On-screen crop window (CSS px) and exported square (px). */
const VIEWPORT = 288;
const OUTPUT = 800;
const MAX_ZOOM = 3;
const KEY_STEP = 12;

interface Offset {
  x: number;
  y: number;
}

interface PhotoCropperProps {
  file: File;
  onCancel: () => void;
  onConfirm: (cropped: Blob) => void;
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

/**
 * Lets the person frame their face inside a circle before upload: drag (or
 * arrow keys) to move, slider to zoom. Exports a centred square image.
 */
export function PhotoCropper({ file, onCancel, onConfirm }: PhotoCropperProps) {
  const t = useTranslations("photo.crop");
  // A data URL (not an object URL) has nothing to revoke, so React's double
  // effect run in development cannot break the preview.
  const [url, setUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const drag = useRef<{ start: Offset; pointer: Offset } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () =>
      setUrl(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  const scale = natural ? Math.max(VIEWPORT / natural.w, VIEWPORT / natural.h) * zoom : 1;
  const shown = natural ? { w: natural.w * scale, h: natural.h * scale } : { w: 0, h: 0 };
  const limits = { x: (shown.w - VIEWPORT) / 2, y: (shown.h - VIEWPORT) / 2 };

  const move = useCallback(
    (next: Offset) =>
      setOffset({ x: clamp(next.x, limits.x), y: clamp(next.y, limits.y) }),
    [limits.x, limits.y],
  );

  // Zooming out can leave a stale offset: clamp on read so the image always covers the circle.
  const position = { x: clamp(offset.x, limits.x), y: clamp(offset.y, limits.y) };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { start: position, pointer: { x: event.clientX, y: event.clientY } };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    move({
      x: drag.current.start.x + event.clientX - drag.current.pointer.x,
      y: drag.current.start.y + event.clientY - drag.current.pointer.y,
    });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const deltas: Record<string, Offset> = {
      ArrowLeft: { x: KEY_STEP, y: 0 },
      ArrowRight: { x: -KEY_STEP, y: 0 },
      ArrowUp: { x: 0, y: KEY_STEP },
      ArrowDown: { x: 0, y: -KEY_STEP },
    };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    move({ x: position.x + delta.x, y: position.y + delta.y });
  };

  const exportCrop = () => {
    const image = imageRef.current;
    if (!image || !natural) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const context = canvas.getContext("2d");
    if (!context) return;
    const factor = OUTPUT / VIEWPORT;
    const left = VIEWPORT / 2 - shown.w / 2 + position.x;
    const top = VIEWPORT / 2 - shown.h / 2 + position.y;
    context.drawImage(
      image,
      left * factor,
      top * factor,
      shown.w * factor,
      shown.h * factor,
    );
    canvas.toBlob((blob) => blob && onConfirm(blob), "image/webp", 0.92);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-crop-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="bg-surface w-full max-w-sm space-y-4 rounded-xl p-5 shadow-2xl">
        <h2 id="photo-crop-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("hint")}</p>
        <div
          role="application"
          aria-label={t("area")}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onKeyDown={onKeyDown}
          className="focus-visible:outline-ring relative mx-auto cursor-grab touch-none overflow-hidden rounded-lg bg-black focus-visible:outline-2 active:cursor-grabbing"
          style={{ width: VIEWPORT, height: VIEWPORT }}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
            <img
              ref={imageRef}
              src={url}
              alt=""
              draggable={false}
              onLoad={(event) =>
                setNatural({
                  w: event.currentTarget.naturalWidth,
                  h: event.currentTarget.naturalHeight,
                })
              }
              className="pointer-events-none absolute max-w-none select-none"
              style={{
                width: shown.w || "auto",
                height: shown.h || "auto",
                left: VIEWPORT / 2 - shown.w / 2 + position.x,
                top: VIEWPORT / 2 - shown.h / 2 + position.y,
              }}
            />
          ) : null}
          {/* Circle guide: everything outside it is dimmed. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{ boxShadow: "0 0 0 999px rgb(0 0 0 / 0.55)" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/80"
          />
        </div>
        <label className="flex items-center gap-3 text-sm">
          <ZoomIn className="text-muted-foreground size-4" aria-hidden="true" />
          <span className="sr-only">{t("zoom")}</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="accent-primary w-full"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="button" onClick={exportCrop} disabled={!natural}>
            {t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
