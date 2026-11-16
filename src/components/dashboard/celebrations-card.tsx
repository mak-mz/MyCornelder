"use client";

import { Award, Cake, CheckCircle2, Heart, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Balloons,
  type BirthdayFrequency,
  ConfettiBurst,
  Halo,
  Sparkles,
  claimCelebration,
} from "./celebration-effects";
import { CongratulateForm } from "./congratulate-form";
import { prefersReducedMotion } from "@/lib/motion";

export interface CelebrationItem {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
  /** Next occurrence, ISO date at UTC midnight. */
  date: string;
  kind: "birthday" | "anniversary";
  years?: number;
  congratulations: number;
  myMessage: string | null;
}

const ROTATE_MS = 7000;
const BURST_MS = 3600;
const DAY_MS = 86_400_000;

function maputoTodayUtc(): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maputo" }).format(
    new Date(),
  );
  return Date.parse(`${day}T00:00:00Z`);
}

function daysUntil(isoDate: string): number {
  return Math.max(0, Math.round((Date.parse(isoDate) - maputoTodayUtc()) / DAY_MS));
}

function firstName(displayName: string): string {
  return displayName.split(" ")[0] ?? displayName;
}

function itemKey(item: CelebrationItem): string {
  return `${item.kind}-${item.userId}`;
}

/** Confetti burst that can be replayed (on load and after sending). */
function useBurst(): [number | null, () => void] {
  const [burst, setBurst] = useState<number | null>(null);
  const play = useCallback(() => {
    if (prefersReducedMotion()) return;
    setBurst(Date.now());
  }, []);
  useEffect(() => {
    if (burst === null) return;
    const stop = window.setTimeout(() => setBurst(null), BURST_MS);
    return () => window.clearTimeout(stop);
  }, [burst]);
  return [burst, play];
}

/**
 * "Aniversários e celebrações": the week's list on the left and an animated
 * spotlight beside it. Congratulations written here are saved on the
 * celebrated person's profile.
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
  const tc = useTranslations("congratulations");
  const format = useFormatter();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [composing, setComposing] = useState(false);
  const [sent, setSent] = useState<Record<string, number>>({});
  const [burst, playBurst] = useBurst();
  const paused = hovered || composing;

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
    if (items.length === 0 || !claimCelebration(frequency, "celebrations")) return;
    const start = window.setTimeout(playBurst, 300);
    return () => window.clearTimeout(start);
  }, [items.length, frequency, playBurst]);

  const current = items[index % Math.max(items.length, 1)];
  const onSent = useCallback(
    (count: number) => {
      if (!current) return;
      setSent((previous) => ({ ...previous, [itemKey(current)]: count }));
      setComposing(false);
      playBurst();
    },
    [current, playBurst],
  );
  const select = (position: number) => {
    setComposing(false);
    setIndex(position);
  };
  const dateLabel = (iso: string) =>
    format.dateTime(new Date(iso), { day: "2-digit", month: "2-digit", timeZone: "UTC" });

  const header = (
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <Award className="text-gold size-4" aria-hidden="true" />
        {t("celebrations")}
      </CardTitle>
    </CardHeader>
  );

  if (!current) {
    return (
      <Card>
        {header}
        <CardContent>
          <p className="text-muted-foreground text-sm">{t("noCelebrations")}</p>
        </CardContent>
      </Card>
    );
  }

  const key = itemKey(current);
  const days = daysUntil(current.date);
  const count = sent[key] ?? current.congratulations;
  const alreadySent = key in sent || current.myMessage !== null;
  const name = firstName(current.displayName);

  return (
    <Card>
      {header}
      <CardContent>
        <div
          className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          <ul className="order-2 space-y-1 text-sm lg:order-1">
            {items.map((entry, position) => {
              const selected = position === index;
              return (
                <li key={itemKey(entry)}>
                  <button
                    type="button"
                    onClick={() => select(position)}
                    aria-pressed={selected}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors",
                      selected
                        ? "bg-accent/10 ring-accent/40 ring-1"
                        : "hover:bg-surface-muted",
                    )}
                  >
                    <Avatar name={entry.displayName} src={entry.photoUrl} size="md" />
                    <span className="min-w-0 flex-1">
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
                    {entry.kind === "birthday" ? (
                      <Cake className="text-accent size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <PartyPopper
                        className="text-gold size-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <section
            aria-label={t("spotlight.label")}
            className="mc-aurora relative order-1 flex min-h-80 flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b1b4d] via-[#2E2E6F] to-[#4a3a8c] p-6 text-center text-white shadow-lg lg:order-2"
          >
            <Balloons />
            {burst !== null ? <ConfettiBurst key={burst} /> : null}
            <div
              key={key}
              className="relative z-10 flex w-full flex-col items-center gap-3"
            >
              <div className="mc-pop relative mt-2">
                <Sparkles />
                <Halo />
                <Avatar
                  name={current.displayName}
                  src={current.photoUrl}
                  size="2xl"
                  className="relative ring-4 ring-white/90"
                />
                <span
                  aria-hidden="true"
                  className="bg-accent text-accent-foreground mc-bob absolute -right-2 -bottom-1 inline-flex size-11 items-center justify-center rounded-full shadow-lg ring-2 ring-white"
                >
                  {current.kind === "birthday" ? (
                    <Cake className="size-6" />
                  ) : (
                    <PartyPopper className="size-6" />
                  )}
                </span>
              </div>
              <h3
                className="mc-slide-in bg-gradient-to-r from-white via-[#FFD27A] to-white bg-clip-text text-2xl font-bold text-transparent sm:text-3xl"
                style={{ animationDelay: "120ms" }}
              >
                {current.kind === "birthday"
                  ? t("spotlight.birthday", { name })
                  : t("spotlight.anniversary", { name, years: current.years ?? 0 })}
              </h3>
              <p
                className="mc-slide-in text-sm text-white/85"
                style={{ animationDelay: "220ms" }}
              >
                {days === 0
                  ? t("spotlight.today")
                  : t("spotlight.inDays", { days, date: dateLabel(current.date) })}
              </p>

              <p aria-live="polite" className="text-sm text-white/90">
                {count > 0 ? (
                  <Link
                    href={`/directory/${current.userId}#parabens`}
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Heart
                      className="text-accent size-4 fill-current"
                      aria-hidden="true"
                    />
                    {tc("count", { count })}
                  </Link>
                ) : null}
              </p>

              {current.userId === viewerId ? (
                <Link
                  href={`/directory/${current.userId}#parabens`}
                  className="text-sm font-medium text-white underline-offset-4 hover:underline"
                >
                  {t("spotlight.yours")}
                </Link>
              ) : composing ? (
                <CongratulateForm
                  recipientId={current.userId}
                  firstName={name}
                  occasion={current.kind === "birthday" ? "BIRTHDAY" : "WORK_ANNIVERSARY"}
                  initialMessage={current.myMessage}
                  onSent={onSent}
                  onCancel={() => setComposing(false)}
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  {alreadySent ? (
                    <p className="inline-flex items-center gap-1.5 text-sm text-white">
                      <CheckCircle2
                        className="size-4 text-emerald-300"
                        aria-hidden="true"
                      />
                      {tc("alreadySent", { name })}
                    </p>
                  ) : null}
                  <Button
                    variant={alreadySent ? "ghost" : "accent"}
                    onClick={() => setComposing(true)}
                    className={cn(
                      alreadySent && "text-white hover:bg-white/15 hover:text-white",
                      !alreadySent && "shadow-lg",
                    )}
                  >
                    <PartyPopper aria-hidden="true" />
                    {alreadySent ? tc("edit") : t("spotlight.congratulate")}
                  </Button>
                </div>
              )}
            </div>
            {items.length > 1 ? (
              <div className="relative z-10 mt-2 flex gap-1.5">
                {items.map((entry, position) => (
                  <button
                    key={itemKey(entry)}
                    type="button"
                    aria-label={t("spotlight.goTo", { name: entry.displayName })}
                    aria-current={position === index}
                    onClick={() => select(position)}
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
