"use client";

import { useLocale } from "next-intl";
import { Fragment, useEffect, useState } from "react";

const SECOND_MS = 1_000;
const TIME_ZONE = "Africa/Maputo";

/** Hours, minutes and seconds in Mozambique, as two-digit strings. */
function timeParts(now: Date, tag: string): string[] {
  const parts = new Intl.DateTimeFormat(tag, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: TIME_ZONE,
  }).formatToParts(now);
  return ["hour", "minute", "second"].map(
    (type) => parts.find((part) => part.type === type)?.value ?? "00",
  );
}

/**
 * Date and time in Mozambique, ticking every second with blinking colons.
 * Rendered only after mount so the server and the browser never disagree
 * about the time (no hydration mismatch).
 */
export function TopbarClock() {
  const locale = useLocale();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer: number;
    // Tick on each new second, so the seconds change in step with the colons.
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, SECOND_MS - (Date.now() % SECOND_MS));
    };
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!now) return <span className="inline-block w-56" aria-hidden="true" />;
  const tag = locale === "pt" ? "pt-MZ" : "en-GB";
  const date = new Intl.DateTimeFormat(tag, {
    weekday: "short",
    day: "numeric",
    month: "long",
    timeZone: TIME_ZONE,
  }).format(now);
  const parts = timeParts(now, tag);

  return (
    <time
      dateTime={now.toISOString()}
      aria-label={`${date}, ${parts.join(":")}`}
      className="text-sm font-semibold whitespace-nowrap tabular-nums"
    >
      <span aria-hidden="true">
        {date}{" "}
        {parts.map((part, index) => (
          <Fragment key={index}>
            {index > 0 ? <span className="mc-blink">:</span> : null}
            {part}
          </Fragment>
        ))}
      </span>
    </time>
  );
}
