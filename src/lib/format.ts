import { toMaputoDateTimeLocal } from "./maputo-time";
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

/** `datetime-local` input value for a Date, in Maputo wall time, or empty. */
export function toDateTimeLocalValue(value: Date | null | undefined): string {
  return toMaputoDateTimeLocal(value);
}

/** `YYYY-MM-DD` for a date input; empty when there is no date. */
export function toDateInput(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : "";
}
