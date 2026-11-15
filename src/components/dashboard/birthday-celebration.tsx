"use client";

import { Cake, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface BirthdayPerson {
  userId: string;
  displayName: string;
  jobTitle: string | null;
  photoUrl: string | null;
}

export interface BirthdayFrequency {
  times: number;
  period: "visit" | "session" | "day" | "week";
}

const CONFETTI_PIECES = 36;
const CONFETTI_COLOURS = ["#FF9012", "#2E2E6F", "#FFFFFF", "#A1A1AC", "#FFB55C"];
const CELEBRATION_MS = 6000;

function periodKey(period: BirthdayFrequency["period"], now: Date): string {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Maputo" }).format(now);
  if (period === "week") {
    const start = new Date(`${day}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
    return `week-${start.toISOString().slice(0, 10)}`;
  }
  return `${period}-${day}`;
}

/**
 * Plays the celebration if this viewer has not yet seen it `times` times in
 * the current period, and records the play. Storage problems mean "play".
 */
export function claimCelebration(
  frequency: BirthdayFrequency,
  scope = "birthday",
): boolean {
  if (frequency.period === "visit") return true;
  try {
    const storage =
      frequency.period === "session" ? window.sessionStorage : window.localStorage;
    const key = `mc_${scope}_${periodKey(frequency.period, new Date())}`;
    const played = Number(storage.getItem(key) ?? "0");
    if (played >= frequency.times) return false;
    storage.setItem(key, String(played + 1));
    return true;
  } catch {
    return true;
  }
}

export function Confetti() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: CONFETTI_PIECES }, (_, index) => {
        const size = 6 + (index % 4) * 2;
        const style = {
          left: `${(index * 37) % 100}%`,
          width: size,
          height: size * 0.6,
          background: CONFETTI_COLOURS[index % CONFETTI_COLOURS.length],
          "--drift": `${((index % 7) - 3) * 18}px`,
          "--duration": `${2.4 + (index % 5) * 0.35}s`,
          "--delay": `${(index % 9) * 0.12}s`,
        } as CSSProperties;
        return (
          <span
            key={index}
            className="mc-confetti-piece absolute top-0 block rounded-sm"
            style={style}
          />
        );
      })}
    </div>
  );
}

/**
 * Birthday section at the top of the home page. The card is shown all day;
 * the confetti animation plays as often as administrators allow.
 */
export function BirthdayCelebration({
  people,
  frequency,
  viewerId,
}: {
  people: readonly BirthdayPerson[];
  frequency: BirthdayFrequency;
  viewerId: string;
}) {
  const t = useTranslations("dashboard.birthday");
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    if (people.length === 0 || !claimCelebration(frequency)) return;
    const start = window.setTimeout(() => setCelebrating(true), 0);
    const stop = window.setTimeout(() => setCelebrating(false), CELEBRATION_MS);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
    };
  }, [people.length, frequency]);

  if (people.length === 0) return null;
  const isMine = people.some((person) => person.userId === viewerId);
  const names = people.map((person) => person.displayName.split(" ")[0]).join(", ");

  return (
    <section
      aria-labelledby="birthday-heading"
      className="from-sidebar to-primary relative overflow-hidden rounded-2xl bg-gradient-to-br p-6 text-white shadow-lg"
    >
      {celebrating ? <Confetti /> : null}
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <span
          className={cn(
            "bg-accent text-accent-foreground inline-flex size-14 shrink-0 items-center justify-center rounded-full",
            celebrating && "mc-wiggle",
          )}
          aria-hidden="true"
        >
          <Cake className="size-7" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="birthday-heading" className="text-2xl font-semibold text-white">
            {isMine ? t("forYou") : t("title", { names })}
          </h2>
          <p className="text-white/80">{isMine ? t("forYouHint") : t("subtitle")}</p>
        </div>
      </div>
      <ul className="relative mt-5 flex flex-wrap gap-4">
        {people.map((person) => (
          <li
            key={person.userId}
            className={cn(
              "flex items-center gap-3 rounded-xl bg-white/10 p-3 pr-4 backdrop-blur",
              celebrating && "mc-pop",
            )}
          >
            <Avatar
              name={person.displayName}
              src={person.photoUrl}
              size="lg"
              className="ring-accent ring-2"
            />
            <div className="min-w-0">
              <Link
                href={`/directory/${person.userId}`}
                className="block font-semibold text-white hover:underline"
              >
                {person.displayName}
              </Link>
              {person.jobTitle ? (
                <p className="text-xs text-white/75">{person.jobTitle}</p>
              ) : null}
              {person.userId !== viewerId ? (
                <Link
                  href="/recognition"
                  className={buttonVariants({
                    variant: "accent",
                    size: "sm",
                    className: "mt-2",
                  })}
                >
                  <PartyPopper aria-hidden="true" />
                  {t("congratulate")}
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
