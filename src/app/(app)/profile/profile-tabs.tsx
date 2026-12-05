import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

interface ProfileTabsProps {
  current: "profile" | "card";
}

const TABS = [
  { key: "profile", href: "/profile" },
  { key: "card", href: "/profile/card" },
] as const;

/** Profile and business card, side by side (shown only while cards are on). */
export async function ProfileTabs({ current }: ProfileTabsProps) {
  const t = await getTranslations("myCard.tabs");
  return (
    <nav aria-label={t("label")} className="border-border flex gap-4 border-b">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === current ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-1 pb-2 text-sm font-medium",
            tab.key === current
              ? "border-primary text-foreground"
              : "text-muted-foreground hover:text-foreground border-transparent",
          )}
        >
          {t(tab.key)}
        </Link>
      ))}
    </nav>
  );
}
