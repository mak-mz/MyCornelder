"use client";

import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { StatementKind } from "@/modules/statements/kinds";
import { prefersReducedMotion } from "./celebration-effects";

export interface CarouselStatement {
  id: string;
  kind: StatementKind;
  title: string;
  body: string;
}

const ROTATE_MS = 8000;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Mission, vision and values of Cornelder de Moçambique, rotating at the top
 * of the home page. Pauses on hover, on focus and with the pause control.
 */
export function StatementsCarousel({
  statements,
}: {
  statements: readonly CarouselStatement[];
}) {
  const t = useTranslations("dashboard.statements");
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [reduced, setReduced] = useState(false);
  const total = statements.length;
  const paused = hovered || focused || stopped || reduced;

  useEffect(() => {
    const timer = window.setTimeout(() => setReduced(prefersReducedMotion()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (total < 2 || paused) return;
    const timer = window.setTimeout(
      () => setIndex((current) => (current + 1) % total),
      ROTATE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [index, total, paused]);

  const current = statements[index % Math.max(total, 1)];
  if (!current) return null;
  const go = (step: number) => setIndex((value) => (value + step + total) % total);

  return (
    <section
      aria-roledescription={t("roleDescription")}
      aria-label={t("label")}
      className="bg-sidebar relative overflow-hidden rounded-xl text-white"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className="grid gap-4 p-6 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-8 sm:p-8">
        <p className="text-accent flex items-baseline justify-between text-sm font-medium sm:block">
          <span className="block">{t(`kinds.${current.kind}`)}</span>
          <span className="block text-white/50 tabular-nums sm:mt-1">
            {pad(index + 1)} / {pad(total)}
          </span>
        </p>
        <div
          key={current.id}
          aria-live={paused ? "polite" : "off"}
          aria-roledescription={t("slide")}
          aria-label={t("position", { current: index + 1, total })}
          className="mc-fade min-h-28 sm:border-l sm:border-white/15 sm:pl-8"
        >
          <h2 className="text-xl font-semibold text-white sm:text-2xl">
            {current.title}
          </h2>
          <p className="mt-2 max-w-3xl text-[0.95rem] leading-relaxed text-white/80">
            {current.body}
          </p>
        </div>
      </div>

      {total > 1 ? (
        <>
          <div className="flex items-center justify-end gap-5 px-6 pb-5 text-sm sm:px-8">
            <ControlButton onClick={() => go(-1)}>{t("previous")}</ControlButton>
            <ControlButton
              onClick={() => setStopped((value) => !value)}
              label={stopped ? t("play") : t("pause")}
            >
              {stopped ? t("playShort") : t("pauseShort")}
            </ControlButton>
            <ControlButton onClick={() => go(1)}>{t("next")}</ControlButton>
          </div>
          <span
            aria-hidden="true"
            key={`${current.id}-${paused}`}
            className={cn(
              "bg-accent absolute inset-x-0 bottom-0 h-0.5",
              paused ? "scale-x-0" : "mc-progress",
            )}
            style={{ "--duration": `${ROTATE_MS}ms` } as CSSProperties}
          />
        </>
      ) : null}
    </section>
  );
}

function ControlButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label?: string;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="focus-visible:outline-accent rounded-sm text-white/70 underline-offset-4 transition-colors hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {children}
    </button>
  );
}
