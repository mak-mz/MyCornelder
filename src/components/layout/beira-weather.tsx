import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  type LucideIcon,
  Sun,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { logger } from "@/lib/logger";

/** Beira, Sofala. Open-Meteo needs no key; results are cached for 15 minutes. */
const BEIRA = { latitude: -19.8436, longitude: 34.8389 };
const REVALIDATE_SECONDS = 900;
const TIMEOUT_MS = 2500;
const ENDPOINT =
  `https://api.open-meteo.com/v1/forecast?latitude=${BEIRA.latitude}` +
  `&longitude=${BEIRA.longitude}&current=temperature_2m,weather_code&timezone=Africa%2FMaputo`;

type Condition = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "storm";

const ICONS: Record<Condition, LucideIcon> = {
  clear: Sun,
  partly: CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  storm: CloudLightning,
};

/** WMO weather codes, as used by Open-Meteo. */
export function conditionFor(code: number): Condition {
  if (code === 0) return "clear";
  if (code <= 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 95) return "storm";
  return "rain";
}

async function fetchCurrent(): Promise<{ temperature: number; code: number } | null> {
  try {
    const response = await fetch(ENDPOINT, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      current?: { temperature_2m?: unknown; weather_code?: unknown };
    };
    const temperature = body.current?.temperature_2m;
    const code = body.current?.weather_code;
    if (typeof temperature !== "number" || typeof code !== "number") return null;
    return { temperature, code };
  } catch (error: unknown) {
    logger.warn("weather.unavailable", { error: String(error) });
    return null;
  }
}

/** Current temperature in Beira; renders nothing if the service is unreachable. */
export async function BeiraWeather() {
  const [current, t] = await Promise.all([fetchCurrent(), getTranslations("topbar")]);
  if (!current) return null;
  const condition = conditionFor(current.code);
  const Icon = ICONS[condition];
  const label = t("weather", {
    temperature: Math.round(current.temperature),
    condition: t(`conditions.${condition}`),
  });

  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap"
      title={label}
    >
      <Icon className="text-accent size-4" aria-hidden="true" />
      <span className="font-semibold tabular-nums">
        {Math.round(current.temperature)}°C
      </span>
      <span className="text-muted-foreground">Beira</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
