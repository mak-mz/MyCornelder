"use client";

import { ExternalLink, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { buttonVariants } from "@/components/ui/button";
import type { CampaignFrequency } from "@/modules/campaigns/schemas";

export interface PopupCampaign {
  id: string;
  version: string;
  title: string;
  body: string | null;
  media: { url: string; kind: string } | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  frequency: CampaignFrequency;
}

const OPEN_DELAY_MS = 600;

function todayInMaputo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maputo" }).format(
    new Date(),
  );
}

function storageFor(frequency: CampaignFrequency): Storage | null {
  try {
    return frequency === "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function keyFor(campaign: PopupCampaign): string {
  return `mc_campaign_${campaign.id}_${campaign.version}`;
}

/** Whether this viewer should see the campaign now, per its frequency. */
function isDue(campaign: PopupCampaign): boolean {
  const storage = storageFor(campaign.frequency);
  if (!storage) return true;
  try {
    const seen = storage.getItem(keyFor(campaign));
    if (campaign.frequency === "daily") return seen !== todayInMaputo();
    return seen === null;
  } catch {
    return true;
  }
}

function markSeen(campaign: PopupCampaign): void {
  const storage = storageFor(campaign.frequency);
  try {
    storage?.setItem(
      keyFor(campaign),
      campaign.frequency === "daily" ? todayInMaputo() : "seen",
    );
  } catch {
    // Private mode or blocked storage: the pop-up may show again, which is harmless.
  }
}

/**
 * Campaign pop-up on the home page, like the public CdM website. Shows the
 * first running campaign that is due for this viewer; closing it (or using
 * its button) records that it was seen.
 */
export function CampaignPopup({ campaigns }: { campaigns: readonly PopupCampaign[] }) {
  const t = useTranslations("campaign");
  const [open, setOpen] = useState<PopupCampaign | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const due = campaigns.find(isDue);
    if (!due) return;
    const timer = window.setTimeout(() => setOpen(due), OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [campaigns]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        markSeen(open);
        setOpen(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const close = () => {
    markSeen(open);
    setOpen(null);
  };
  const external = open.ctaUrl?.startsWith("http");

  // Portalled to <body>: inside the page's `space-y-*` stack the overlay picked
  // up a bottom margin and left the foot of the screen uncovered.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={(event) => event.target === event.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-title"
        className="mc-pop bg-surface relative w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={close}
          aria-label={t("close")}
          className="absolute top-3 right-3 z-10 inline-flex size-9 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/65"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
        {open.media ? (
          open.media.kind === "video" ? (
            <video
              src={open.media.url}
              autoPlay
              muted
              loop
              playsInline
              controls
              className="aspect-video w-full bg-black object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded media
            <img src={open.media.url} alt="" className="max-h-80 w-full object-cover" />
          )
        ) : (
          <div className="bg-sidebar h-3" aria-hidden="true" />
        )}
        <div className="space-y-3 p-6">
          <h2 id="campaign-title" className="text-xl font-semibold">
            {open.title}
          </h2>
          {open.body ? (
            <p className="text-muted-foreground text-sm whitespace-pre-line">
              {open.body}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={close}
              className={buttonVariants({ variant: "ghost" })}
            >
              {t("dismiss")}
            </button>
            {open.ctaUrl && open.ctaLabel ? (
              <a
                href={open.ctaUrl}
                onClick={() => markSeen(open)}
                target={external ? "_blank" : undefined}
                rel={external ? "noopener noreferrer" : undefined}
                className={buttonVariants({ variant: "accent" })}
              >
                {open.ctaLabel}
                {external ? <ExternalLink aria-hidden="true" /> : null}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
