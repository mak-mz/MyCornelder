"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

const ANIMATION_MS = 1500;
const REDUCED_MS = 300;

/**
 * Shown once the password is accepted: the emblem pops in, a ring closes
 * around it and a welcome line rises, then the intranet opens. A full page
 * load is used so every layout reads the new session.
 */
export function WelcomeOverlay({ redirectTo }: { redirectTo: string }) {
  const t = useTranslations("auth");

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(
      () => window.location.replace(redirectTo),
      reduced ? REDUCED_MS : ANIMATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [redirectTo]);

  return (
    <div
      role="status"
      aria-live="assertive"
      className="bg-sidebar fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 text-white"
    >
      <div className="relative size-32">
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke="rgb(255 255 255 / 0.15)"
            strokeWidth="2"
          />
          <circle
            cx="50"
            cy="50"
            r="48"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="3"
            strokeLinecap="round"
            className="mc-ring"
          />
        </svg>
        <div className="mc-pop absolute inset-5 flex items-center justify-center rounded-full bg-white">
          <Image src="/brand/icon.png" alt="" width={64} height={64} priority />
        </div>
      </div>
      <p className="mc-rise text-2xl font-semibold" style={{ animationDelay: "350ms" }}>
        {t("welcomeBack")}
      </p>
      <p
        className="mc-rise text-sidebar-foreground text-sm"
        style={{ animationDelay: "500ms" }}
      >
        {t("openingIntranet")}
      </p>
    </div>
  );
}
