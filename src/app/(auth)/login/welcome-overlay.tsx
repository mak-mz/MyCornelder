"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import type { WelcomeStatement } from "./actions";
import { prefersReducedMotion } from "@/lib/motion";

const ANIMATION_MS = 1500;
const REDUCED_MS = 300;
/** Long enough to read a value or the mission before the intranet opens. */
const READING_MS = 5500;

/**
 * Shown once the password is accepted: the emblem pops in, a ring closes
 * around it and a welcome line rises, then the intranet opens. When there is
 * a mission, vision or value to show, it stays a few seconds longer so it can
 * be read, and "Continuar" skips the wait. A full page load is used so every
 * layout reads the new session.
 */
export function WelcomeOverlay({
  redirectTo,
  statement,
}: {
  redirectTo: string;
  statement?: WelcomeStatement;
}) {
  const t = useTranslations("auth");
  const kinds = useTranslations("dashboard.statements.kinds");
  const open = () => window.location.replace(redirectTo);

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const delay = statement ? READING_MS : reduced ? REDUCED_MS : ANIMATION_MS;
    const timer = window.setTimeout(() => window.location.replace(redirectTo), delay);
    return () => window.clearTimeout(timer);
  }, [redirectTo, statement]);

  return (
    <div
      role="status"
      aria-live="assertive"
      className="bg-sidebar fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 p-6 text-white"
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
      {statement ? (
        <figure
          className="mc-rise max-w-xl border-t border-white/15 px-6 pt-6 text-center"
          style={{ animationDelay: "700ms" }}
        >
          <figcaption className="text-accent text-sm font-medium">
            {kinds(statement.kind)}
          </figcaption>
          <p className="mt-2 text-xl font-semibold">{statement.title}</p>
          <blockquote className="text-sidebar-foreground mt-2 leading-relaxed">
            {statement.body}
          </blockquote>
        </figure>
      ) : null}
      <div
        className="mc-rise flex items-center gap-4 text-sm"
        style={{ animationDelay: statement ? "900ms" : "500ms" }}
      >
        <span className="text-sidebar-foreground">{t("openingIntranet")}</span>
        {statement ? (
          <button
            type="button"
            onClick={open}
            className="rounded-sm text-white underline underline-offset-4 hover:text-white/80"
          >
            {t("continue")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
