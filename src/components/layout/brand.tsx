import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface BrandProps {
  /** `dark` for blue surfaces (white logo), `light` for white surfaces (colour logo). */
  tone?: "dark" | "light";
  withTagline?: boolean;
  /** Rendered logo width in CSS pixels. */
  width?: number;
  /** Emblem only, for the collapsed sidebar. */
  compact?: boolean;
  className?: string;
}

/**
 * Official Cornelder de Moçambique logo, embedded (never redrawn) as the
 * brand guide requires. Files live in public/brand/.
 */
const LOGOS = {
  light: { src: "/brand/logo.png", width: 3209, height: 765 },
  dark: { src: "/brand/logo-white.png", width: 1000, height: 250 },
} as const;

export function Brand({
  tone = "dark",
  withTagline = false,
  width = 168,
  compact = false,
  className,
}: BrandProps) {
  const t = useTranslations("app");
  if (compact) {
    return (
      <Link href="/" className={cn("inline-flex", className)} aria-label={t("name")}>
        <Image src="/brand/icon.png" alt={t("company")} width={36} height={36} priority />
      </Link>
    );
  }
  const logo = LOGOS[tone];
  const height = Math.round((width * logo.height) / logo.width);

  return (
    <Link
      href="/"
      className={cn("inline-flex flex-col gap-1.5", className)}
      aria-label={t("name")}
    >
      <Image
        src={logo.src}
        alt={t("company")}
        width={width}
        height={height}
        priority
        className="h-auto"
        style={{ width }}
      />
      {withTagline ? (
        <span
          className={cn(
            "text-[11px] leading-tight",
            tone === "dark" ? "text-sidebar-foreground/85" : "text-muted-foreground",
          )}
        >
          {t("name")} · {t("slogan")}
        </span>
      ) : null}
    </Link>
  );
}
