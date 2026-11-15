"use client";

import {
  Anchor,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gem,
  type LucideIcon,
  Pause,
  Play,
  Target,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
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

const ICONS: Record<StatementKind, LucideIcon> = {
  MISSION: Target,
  VISION: Compass,
  VALUE: Gem,
  TAGLINE: Anchor,
};

/**
 * Mission, vision and values of Cornelder de Moçambique, rotating at the top
 * of the home page. Pauses on hover, on focus and with the pause button.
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
  const Icon = ICONS[current.kind];
  const go = (step: number) => setIndex((value) => (value + step + total) % total);
  const valueNumber =
    current.kind === "VALUE"
      ? statements.slice(0, index + 1).filter((item) => item.kind === "VALUE").length
      : 0;
  const valueTotal = statements.filter((item) => item.kind === "VALUE").length;

  return (
    <section
      aria-roledescription={t("roleDescription")}
      aria-label={t("label")}
      className={cn(
        "mc-aurora relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b1b4d] via-[#2E2E6F] to-[#24407a] text-white shadow-lg",
        paused && "mc-paused",
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <Waves />
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute -top-6 -right-6 size-48 text-white/[0.06] sm:size-64"
      />

      <div
        key={current.id}
        aria-live={paused ? "polite" : "off"}
        aria-roledescription={t("slide")}
        aria-label={t("position", { current: index + 1, total })}
        className="relative flex min-h-48 flex-col gap-4 p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8"
      >
        <span
          aria-hidden="true"
          className="mc-pop bg-accent/90 text-accent-foreground inline-flex size-14 shrink-0 items-center justify-center rounded-2xl shadow-[0_0_32px_rgb(255_144_18/0.55)] sm:size-16"
        >
          <Icon className="size-7 sm:size-8" />
        </span>
        <div className="min-w-0 space-y-1.5">
          <p className="mc-slide-in text-accent text-xs font-semibold tracking-wide">
            {t(`kinds.${current.kind}`)}
            {valueNumber > 0 ? ` · ${valueNumber}/${valueTotal}` : null}
          </p>
          <h2
            className="mc-slide-in text-xl font-semibold text-white sm:text-2xl"
            style={{ animationDelay: "90ms" }}
          >
            {current.title}
          </h2>
          <p
            className="mc-slide-in max-w-3xl text-sm leading-relaxed text-white/85 sm:text-base"
            style={{ animationDelay: "180ms" }}
          >
            {current.body}
          </p>
        </div>
      </div>

      {total > 1 ? (
        <div className="relative flex items-center gap-3 px-6 pb-5 sm:px-8">
          <div className="flex flex-1 gap-1.5">
            {statements.map((statement, position) => (
              <button
                key={statement.id}
                type="button"
                onClick={() => setIndex(position)}
                aria-label={t("goTo", { title: statement.title })}
                aria-current={position === index}
                className="group relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/20 hover:bg-white/35"
              >
                {position < index ? (
                  <span className="absolute inset-0 bg-white/70" />
                ) : position === index ? (
                  <span
                    key={`${statement.id}-${paused}`}
                    className={cn("bg-accent absolute inset-0", !paused && "mc-progress")}
                    style={{ "--duration": `${ROTATE_MS}ms` } as CSSProperties}
                  />
                ) : null}
              </button>
            ))}
          </div>
          <div className="flex shrink-0 gap-1">
            <CarouselButton label={t("previous")} onClick={() => go(-1)}>
              <ChevronLeft className="size-4" />
            </CarouselButton>
            <CarouselButton
              label={stopped ? t("play") : t("pause")}
              onClick={() => setStopped((value) => !value)}
            >
              {stopped ? <Play className="size-4" /> : <Pause className="size-4" />}
            </CarouselButton>
            <CarouselButton label={t("next")} onClick={() => go(1)}>
              <ChevronRight className="size-4" />
            </CarouselButton>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function CarouselButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="focus-visible:ring-accent inline-flex size-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors outline-none hover:bg-white/20 focus-visible:ring-2"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

/** Soft sea waves along the bottom edge — the port, in the background. */
function Waves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 120"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full"
    >
      <path
        d="M0 70c150-40 300 40 450 0s300-40 450 0 225 30 300 10v40H0Z"
        fill="#ffffff"
        opacity="0.05"
      />
      <path
        d="M0 90c200-30 350 30 550 0s350-30 650 5v25H0Z"
        fill="#FF9012"
        opacity="0.08"
      />
    </svg>
  );
}
