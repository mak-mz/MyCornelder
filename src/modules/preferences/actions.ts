"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LOCALES, LOCALE_COOKIE, type Locale } from "@/i18n/request";
import { requireUser } from "@/lib/auth/principal";
import { db } from "@/lib/db";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Switches the interface language and remembers it on the account. */
export async function setLocaleAction(locale: Locale): Promise<void> {
  const user = await requireUser();
  if (!LOCALES.includes(locale)) return;
  await db.user.update({ where: { id: user.id }, data: { locale } });
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
    sameSite: "lax",
    httpOnly: true,
  });
  revalidatePath("/", "layout");
}
