import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

export const LOCALES = ["pt", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "pt";
export const LOCALE_COOKIE = "mc_locale";

function isLocale(value: string | undefined): value is Locale {
  return LOCALES.includes(value as Locale);
}

/**
 * Locale resolution without URL prefixes: a locale passed explicitly (e.g.
 * `getTranslations({ locale })` on the public card or in notifications), else
 * a cookie set from the user's preference, else Portuguese (primary language).
 */
async function resolveLocale(explicitLocale: string | undefined): Promise<Locale> {
  if (isLocale(explicitLocale)) return explicitLocale;
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;
}

export default getRequestConfig(async ({ locale: explicitLocale }) => {
  const locale = await resolveLocale(explicitLocale);
  const messages = (await import(`../../messages/${locale}.json`)).default;

  return { locale, messages, timeZone: "Africa/Maputo" };
});
