"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface CarouselSlide {
  id: string;
  url: string;
  kind: string;
  title: string | null;
  subtitle: string | null;
}

const INTERVAL_MS = 6000;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Cross-fading background for the sign-in page. Advances every few seconds,
 * pauses while hovered or focused, and stays still for people who ask for
 * reduced motion (they can still use the dots).
 */
export function LoginCarousel({
  slides,
  fallbackTitle,
  fallbackSubtitle,
}: {
  slides: readonly CarouselSlide[];
  fallbackTitle: string;
  fallbackSubtitle: string;
}) {
  const t = useTranslations("auth.carousel");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length < 2 || paused || prefersReducedMotion()) return;
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % slides.length),
      INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, [slides.length, paused]);

  const current = slides[index];

  return (
    <div
      className="absolute inset-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((slide, position) => (
        <div
          key={slide.id}
          aria-hidden={position !== index}
          className={cn(
            "absolute inset-0 transition-opacity duration-1000 motion-reduce:transition-none",
            position === index ? "opacity-100" : "opacity-0",
          )}
        >
          {slide.kind === "video" ? (
            <video
              src={slide.url}
              autoPlay
              muted
              loop
              playsInline
              className="size-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
            <img
              src={slide.url}
              alt=""
              className="size-full object-cover"
              loading={position === 0 ? "eager" : "lazy"}
            />
          )}
        </div>
      ))}
      {/* Brand-blue scrim keeps the logo and text readable on any photo. */}
      <div
        aria-hidden="true"
        className="from-sidebar/95 via-sidebar/55 to-sidebar/30 absolute inset-0 bg-gradient-to-t"
      />
      <div
        className="absolute inset-x-6 bottom-12 max-w-md space-y-1.5 lg:inset-x-10 lg:bottom-20 lg:space-y-3"
        aria-live="polite"
      >
        <p className="text-2xl leading-tight font-semibold tracking-tight text-white lg:text-4xl">
          {current?.title ?? fallbackTitle}
        </p>
        <p className="text-sm text-white/85 lg:text-lg">
          {current?.subtitle ?? fallbackSubtitle}
        </p>
      </div>
      {slides.length > 1 ? (
        <div className="absolute bottom-6 left-6 flex gap-2 lg:bottom-10 lg:left-10">
          {slides.map((slide, position) => (
            <button
              key={slide.id}
              type="button"
              aria-label={t("goTo", { number: position + 1 })}
              aria-current={position === index}
              onClick={() => setIndex(position)}
              className={cn(
                "h-1.5 rounded-full transition-all",
                position === index
                  ? "bg-accent w-8"
                  : "w-4 bg-white/50 hover:bg-white/80",
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
