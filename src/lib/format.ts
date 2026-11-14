const LOCALE_TAGS: Record<string, string> = { pt: "pt-PT", en: "en-GB" };
const TIME_ZONE = "Africa/Maputo";

function tag(locale: string): string {
  return LOCALE_TAGS[locale] ?? "pt-PT";
}

export function formatDate(value: Date | string, locale = "pt"): string {
  return new Intl.DateTimeFormat(tag(locale), {
    dateStyle: "medium",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

export function formatDateTime(value: Date | string, locale = "pt"): string {
  return new Intl.DateTimeFormat(tag(locale), {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

const SIZE_UNITS = ["B", "KB", "MB", "GB"] as const;

export function formatFileSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${SIZE_UNITS[unit]}`;
}

/** `datetime-local` input value (local wall time) for a Date, or empty. */
export function toDateTimeLocalValue(value: Date | null | undefined): string {
  if (!value) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}
