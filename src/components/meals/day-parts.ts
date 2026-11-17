/** "segunda-feira" and "16/11" for a `YYYY-MM-DD` date (read as a calendar date). */
export function dayParts(
  isoDate: string,
  locale: string,
): { weekday: string; date: string; long: string } {
  const value = new Date(`${isoDate}T00:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(value);
  return {
    weekday: format({ weekday: "long" }),
    date: format({ day: "2-digit", month: "2-digit" }),
    long: format({ weekday: "long", day: "numeric", month: "long" }),
  };
}
