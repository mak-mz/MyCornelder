"use client";

import { Pause, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { StatementKind } from "@/modules/statements/kinds";
import { prefersReducedMotion } from "./celebration-effects";

export interface CarouselStatement {
  id: string;
  kind: StatementKind;
  title: string;
  body: string;
  /** Poster shown whole beside the text; null keeps the plain blue layout. */
  imageUrl: string | null;
}

const ROTATE_MS = 8000;

/** Mission and vision are named by their kind; values by their own title. */
function useTabLabel(): (statement: CarouselStatement) => string {
  const t = useTranslations("dashboard.statements");
  return (statement) =>
    statement.kind === "MISSION" || statement.kind === "VISION"
      ? t(`kinds.${statement.kind}`)
      : statement.title;
}

/** Downloads every poster once so slides never flash in empty. */
function usePreloadedImages(statements: readonly CarouselStatement[]): void {
  useEffect(() => {
    for (const statement of statements) {
      if (statement.imageUrl) new Image().src = statement.imageUrl;
    }
  }, [statements]);
}

/**
 * Mission, vision and values of Cornelder de Moçambique at the top of the home
 * page: the value's poster whole on the left, its text on the right, and a
 * row of named tabs to jump to any of them. Rotates on its own; pauses on
 * hover, on focus, with the pause control and for reduced motion.
 */
export function StatementsCarousel({
  statements,
}: {
  statements: readonly CarouselStatement[];
}) {
  const t = useTranslations("dashboard.statements");
  const tabLabel = useTabLabel();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [reduced, setReduced] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const total = statements.length;
  const paused = hovered || focused || stopped || reduced;
  usePreloadedImages(statements);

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

  // Keep the active tab in view on narrow screens without scrolling the page.
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.children[index] as HTMLElement | undefined;
    if (!row || !tab) return;
    const left = tab.offsetLeft - row.offsetLeft;
    if (
      left < row.scrollLeft ||
      left + tab.offsetWidth > row.scrollLeft + row.clientWidth
    ) {
      row.scrollTo({ left: left - 16, behavior: reduced ? "auto" : "smooth" });
    }
  }, [index, reduced]);

  const current = statements[index % Math.max(total, 1)];
  if (!current) return null;

  return (
    <section
      aria-roledescription={t("roleDescription")}
      aria-label={t("label")}
      className="bg-sidebar overflow-hidden rounded-xl text-white"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div
        key={current.id}
        aria-live={paused ? "polite" : "off"}
        aria-roledescription={t("slide")}
        aria-label={t("position", { current: index + 1, total })}
        className={cn(
          "mc-fade grid lg:min-h-[17.7rem]",
          current.imageUrl &&
            "sm:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[25rem_minmax(0,1fr)]",
        )}
      >
        {current.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
          <img
            src={current.imageUrl}
            alt=""
            className="aspect-[1200/850] w-full self-start bg-white object-contain"
          />
        ) : null}
        <div className="flex flex-col justify-center p-6 sm:p-8">
          <p className="text-accent text-sm font-medium">{t(`kinds.${current.kind}`)}</p>
          <h2 className="mt-1 text-xl font-semibold text-white sm:text-2xl">
            {current.title}
          </h2>
          <p className="mt-2 max-w-3xl text-[0.95rem] leading-relaxed text-white/80">
            {current.body}
          </p>
        </div>
      </div>

      {total > 1 ? (
        <div className="flex items-stretch border-t border-white/10">
          <div
            ref={tabsRef}
            className="flex min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto"
          >
            {statements.map((statement, position) => (
              <button
                key={statement.id}
                type="button"
                onClick={() => setIndex(position)}
                aria-current={position === index}
                aria-label={t("goTo", { title: tabLabel(statement) })}
                className={cn(
                  "relative shrink-0 px-4 py-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-offset-[-2px]",
                  position === index ? "text-white" : "text-white/55 hover:text-white",
                )}
              >
                {tabLabel(statement)}
                {position === index ? (
                  <span
                    aria-hidden="true"
                    key={`${statement.id}-${paused}`}
                    className={cn(
                      "bg-accent absolute inset-x-4 bottom-0 h-0.5",
                      !paused && "mc-progress",
                    )}
                    style={{ "--duration": `${ROTATE_MS}ms` } as CSSProperties}
                  />
                ) : null}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setStopped((value) => !value)}
            aria-label={stopped ? t("play") : t("pause")}
            className="flex shrink-0 items-center border-l border-white/10 px-4 text-white/70 hover:text-white focus-visible:outline-offset-[-2px]"
          >
            {stopped ? (
              <Play className="size-4" aria-hidden="true" />
            ) : (
              <Pause className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      ) : null}
    </section>
  );
}
