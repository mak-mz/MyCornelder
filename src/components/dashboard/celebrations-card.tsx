"use client";

import { Award, Cake, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  type BirthdayFrequency,
  Confetti,
  claimCelebration,
} from "./birthday-celebration";

export interface CelebrationItem {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
  /** Next occurrence, ISO date at UTC midnight. */
  date: string;
  kind: "birthday" | "anniversary";
  years?: number;
}

const ROTATE_MS = 6000;
const CONFETTI_MS = 4500;
const DAY_MS = 86_400_000;
const BUBBLES = 10;

function maputoTodayUtc(): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maputo" }).format(
    new Date(),
  );
  return Date.parse(`${day}T00:00:00Z`);
}

function daysUntil(isoDate: string): number {
  return Math.max(0, Math.round((Date.parse(isoDate) - maputoTodayUtc()) / DAY_MS));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Soft bubbles drifting up behind the photo (decorative). */
function Bubbles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: BUBBLES }, (_, index) => {
        const size = 10 + (index % 4) * 8;
        const style = {
          left: `${(index * 29 + 7) % 100}%`,
          bottom: -size,
          width: size,
          height: size,
          "--duration": `${6 + (index % 5)}s`,
          "--delay": `${(index * 0.7) % 6}s`,
        } as CSSProperties;
        return (
          <span
            key={index}
            className={cn(
              "mc-float absolute rounded-full",
              index % 3 === 0 ? "bg-accent/60" : "bg-white/35",
            )}
            style={style}
          />
        );
      })}
    </div>
  );
}

function firstName(displayName: string): string {
  return displayName.split(" ")[0] ?? displayName;
}

/**
 * "Aniversários e celebrações": the week's list on the left and, in the
 * space beside it, an animated spotlight that congratulates each colleague in
 * turn, with a button to send them a recognition.
 */
export function CelebrationsCard({
  items,
  frequency,
  viewerId,
}: {
  items: readonly CelebrationItem[];
  frequency: BirthdayFrequency;
  viewerId: string;
}) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confetti, setConfetti] = useState(false);

  useEffect(() => {
    if (items.length < 2 || paused || prefersReducedMotion()) return;
    const timer = window.setInterval(
      () => setIndex((current) => (current + 1) % items.length),
      ROTATE_MS,
    );
    return () => window.clearInterval(timer);
  }, [items.length, paused]);

  // Confetti as often as administrators allow (Definições → aniversários).
  useEffect(() => {
    if (items.length === 0 || prefersReducedMotion()) return;
    if (!claimCelebration(frequency, "celebrations")) return;
    const start = window.setTimeout(() => setConfetti(true), 0);
    const stop = window.setTimeout(() => setConfetti(false), CONFETTI_MS);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
    };
  }, [items.length, frequency]);

  const current = items[index % Math.max(items.length, 1)];
  const dateLabel = (iso: string) =>
    format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", timeZone: "UTC" });

  if (!current) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="text-gold size-4" aria-hidden="true" />
            {t("celebrations")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("noCelebrations")}</p>
        </CardContent>
      </Card>
    );
  }

  const days = daysUntil(current.date);
  const recognitionKind = current.kind === "birthday" ? "BIRTHDAY" : "WORK_ANNIVERSARY";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Award className="text-gold size-4" aria-hidden="true" />
          {t("celebrations")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div
          className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <ul className="order-2 space-y-1 text-sm lg:order-1">
            {items.map((entry, position) => {
              const selected = position === index;
              return (
                <li key={`${entry.kind}-${entry.userId}`}>
                  <button
                    type="button"
                    onClick={() => setIndex(position)}
                    aria-pressed={selected}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors",
                      selected
                        ? "bg-accent/10 ring-accent/40 ring-1"
                        : "hover:bg-surface-muted",
                    )}
                  >
                    <Avatar name={entry.displayName} src={entry.photoUrl} size="md" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {entry.displayName}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {entry.kind === "birthday"
                          ? t("birthdayOn", { date: dateLabel(entry.date) })
                          : t("anniversaryOn", {
                              years: entry.years ?? 0,
                              date: dateLabel(entry.date),
                            })}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section
            aria-label={t("spotlight.label")}
            aria-live="polite"
            className="from-sidebar to-primary relative order-1 flex min-h-64 flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br p-6 text-center text-white shadow-lg lg:order-2"
          >
            <Bubbles />
            {confetti ? <Confetti /> : null}
            <div
              key={`${current.kind}-${current.userId}`}
              className="mc-pop relative flex flex-col items-center gap-3"
            >
              <div className="relative">
                <Avatar
                  name={current.displayName}
                  src={current.photoUrl}
                  size="2xl"
                  className="ring-accent ring-4"
                />
                <span
                  aria-hidden="true"
                  className="bg-accent text-accent-foreground mc-wiggle absolute -right-2 -bottom-1 inline-flex size-11 items-center justify-center rounded-full shadow-md"
                >
                  {current.kind === "birthday" ? (
                    <Cake className="size-6" />
                  ) : (
                    <PartyPopper className="size-6" />
                  )}
                </span>
              </div>
              <h3 className="text-2xl font-semibold text-white">
                {current.kind === "birthday"
                  ? t("spotlight.birthday", { name: firstName(current.displayName) })
                  : t("spotlight.anniversary", {
                      name: firstName(current.displayName),
                      years: current.years ?? 0,
                    })}
              </h3>
              <p className="text-sm text-white/85">
                {days === 0
                  ? t("spotlight.today")
                  : t("spotlight.inDays", { days, date: dateLabel(current.date) })}
              </p>
              {current.userId !== viewerId ? (
                <Link
                  href={`/recognition?para=${current.userId}&tipo=${recognitionKind}#reconhecer`}
                  className={buttonVariants({ variant: "accent", className: "mt-1" })}
                >
                  <PartyPopper aria-hidden="true" />
                  {t("spotlight.congratulate")}
                </Link>
              ) : (
                <p className="text-sm font-medium text-white">{t("spotlight.yours")}</p>
              )}
            </div>
            {items.length > 1 ? (
              <div className="relative mt-2 flex gap-1.5">
                {items.map((entry, position) => (
                  <button
                    key={`${entry.kind}-${entry.userId}`}
                    type="button"
                    aria-label={t("spotlight.goTo", { name: entry.displayName })}
                    aria-current={position === index}
                    onClick={() => setIndex(position)}
                    className={cn(
                      "h-1.5 rounded-full transition-all",
                      position === index
                        ? "bg-accent w-6"
                        : "w-3 bg-white/50 hover:bg-white/80",
                    )}
                  />
                ))}
              </div>
            ) : null}
          </section>
        </div>
      </CardContent>
    </Card>
  );
}
