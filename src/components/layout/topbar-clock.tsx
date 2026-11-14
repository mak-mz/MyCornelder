"use client";

import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

const TICK_MS = 15_000;
const TIME_ZONE = "Africa/Maputo";

/**
 * Date and time in Mozambique. Rendered only after mount so the server and the
 * browser never disagree about the minute (no hydration mismatch).
 */
export function TopbarClock() {
  const locale = useLocale();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setNow(new Date());
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  if (!now) return <span className="inline-block w-36" aria-hidden="true" />;
  const tag = locale === "pt" ? "pt-MZ" : "en-GB";
  const date = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: TIME_ZONE,
  }).format(now);
  const time = new Intl.DateTimeFormat(tag, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(now);

  return (
    <time dateTime={now.toISOString()} className="text-sm whitespace-nowrap tabular-nums">
      <span className="text-muted-foreground">{date}</span>{" "}
      <span className="font-semibold">{time}</span>
    </time>
  );
}
