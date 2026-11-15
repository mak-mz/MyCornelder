"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export interface BirthdayFrequency {
  times: number;
  period: "visit" | "session" | "day" | "week";
}

const COLOURS = ["#FF9012", "#FFB55C", "#FFFFFF", "#F5C542", "#7C8CFF", "#FF6B6B"];
const BURST_PIECES = 64;
const BALLOONS = 7;
const SPARKLES = 8;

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

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Deterministic 0–1 value per index, so server and client render the same. */
function noise(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43_758.5453;
  return value - Math.floor(value);
}

/** Confetti that explodes from the centre, then tumbles down (decorative). */
export function ConfettiBurst() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: BURST_PIECES }, (_, index) => {
        const angle = noise(index, 1) * Math.PI * 2;
        const distance = 90 + noise(index, 2) * 190;
        const shape = index % 3;
        const size = 6 + noise(index, 3) * 6;
        const style = {
          width: shape === 2 ? size * 0.45 : size,
          height: shape === 2 ? size * 2.2 : shape === 1 ? size : size * 0.6,
          background: COLOURS[index % COLOURS.length],
          "--x": `${Math.cos(angle) * distance}px`,
          "--y": `${Math.sin(angle) * distance * 0.75 - 40}px`,
          "--r": `${(noise(index, 4) - 0.5) * 1080}deg`,
          "--duration": `${1.8 + noise(index, 5) * 1.4}s`,
          "--delay": `${noise(index, 6) * 0.25}s`,
        } as CSSProperties;
        return (
          <span
            key={index}
            className={cn(
              "mc-burst absolute top-1/2 left-1/2 block",
              shape === 1 ? "rounded-full" : "rounded-[2px]",
            )}
            style={style}
          />
        );
      })}
    </div>
  );
}

/** Balloons rising and swaying behind the content (decorative, loops). */
export function Balloons() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: BALLOONS }, (_, index) => {
        const width = 26 + noise(index, 7) * 22;
        const style = {
          left: `${4 + ((index * 37 + 11) % 92)}%`,
          width,
          "--duration": `${9 + noise(index, 8) * 6}s`,
          "--delay": `${-noise(index, 9) * 12}s`,
          "--sway": `${2.6 + noise(index, 10) * 1.6}s`,
        } as CSSProperties;
        const colour = COLOURS[(index * 2) % COLOURS.length];
        return (
          <span key={index} className="mc-balloon absolute bottom-0 block" style={style}>
            <span className="mc-sway block">
              <svg viewBox="0 0 40 70" className="w-full overflow-visible opacity-55">
                <path
                  d="M20 2C9 2 3 11 3 20c0 11 9 20 17 22 8-2 17-11 17-22C37 11 31 2 20 2Z"
                  fill={colour}
                />
                <ellipse cx="13" cy="14" rx="4" ry="6" fill="#fff" opacity="0.45" />
                <path d="M17 42h6l-3 4Z" fill={colour} />
                <path
                  d="M20 46c-4 6 4 10 0 16s4 8 0 8"
                  stroke="#fff"
                  strokeOpacity="0.5"
                  strokeWidth="1"
                  fill="none"
                />
              </svg>
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Four-point stars twinkling around a photo (decorative). */
export function Sparkles() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-10">
      {Array.from({ length: SPARKLES }, (_, index) => {
        const angle = (index / SPARKLES) * Math.PI * 2 + noise(index, 11) * 0.5;
        const radius = 44 + noise(index, 12) * 8;
        const size = 10 + noise(index, 13) * 10;
        const style = {
          left: `calc(50% + ${Math.cos(angle) * radius}% - ${size / 2}px)`,
          top: `calc(50% + ${Math.sin(angle) * radius}% - ${size / 2}px)`,
          width: size,
          height: size,
          "--delay": `${noise(index, 14) * 2.4}s`,
        } as CSSProperties;
        return (
          <svg
            key={index}
            viewBox="0 0 24 24"
            className="mc-twinkle absolute"
            style={style}
          >
            <path
              d="M12 0c.9 6.4 5.6 11.1 12 12-6.4.9-11.1 5.6-12 12-.9-6.4-5.6-11.1-12-12C6.4 11.1 11.1 6.4 12 0Z"
              fill={index % 2 === 0 ? "#FFD27A" : "#FFFFFF"}
            />
          </svg>
        );
      })}
    </div>
  );
}

/** Rotating glow ring that sits behind a round photo. */
export function Halo() {
  return (
    <>
      <span
        aria-hidden="true"
        className="mc-halo-spin absolute -inset-2.5 rounded-full opacity-90 blur-[2px]"
        style={{
          background:
            "conic-gradient(from 0deg, #FF9012, #FFD27A, transparent 40%, #FF9012 60%, #FFFFFF, transparent 85%, #FF9012)",
        }}
      />
      <span aria-hidden="true" className="mc-halo-pulse absolute -inset-1 rounded-full" />
    </>
  );
}
