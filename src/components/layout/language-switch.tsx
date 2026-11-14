"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import type { Locale } from "@/i18n/request";
import { cn } from "@/lib/utils";
import { setLocaleAction } from "@/modules/preferences/actions";

const OPTIONS: readonly { locale: Locale; label: string }[] = [
  { locale: "pt", label: "PT" },
  { locale: "en", label: "EN" },
];

/** PT / EN toggle in the top bar. */
export function LanguageSwitch() {
  const t = useTranslations("topbar");
  const current = useLocale();
  const [pending, startTransition] = useTransition();

  return (
    <div
      role="group"
      aria-label={t("language")}
      aria-busy={pending || undefined}
      className="border-border bg-surface-muted inline-flex rounded-md border p-0.5 text-xs font-semibold"
    >
      {OPTIONS.map(({ locale, label }) => {
        const active = current === locale;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={active}
            disabled={pending}
            onClick={() => !active && startTransition(() => setLocaleAction(locale))}
            className={cn(
              "rounded px-2 py-1 transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
