import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import type { PageMeta } from "@/lib/pagination";
import { cn } from "@/lib/utils";

interface PaginationProps {
  meta: PageMeta;
  /** Current search params; `page` is replaced for each link. */
  searchParams: Record<string, string | string[] | undefined>;
}

function hrefForPage(
  page: number,
  searchParams: Record<string, string | string[] | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "page" || value === undefined) continue;
    for (const entry of Array.isArray(value) ? value : [value]) params.append(key, entry);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `?${query}` : "?";
}

export function Pagination({ meta, searchParams }: PaginationProps) {
  const t = useTranslations("common");
  if (meta.totalPages <= 1) return null;

  const linkClass = (disabled: boolean) =>
    cn(
      buttonVariants({ variant: "secondary", size: "sm" }),
      disabled && "pointer-events-none opacity-50",
    );

  return (
    <nav aria-label={t("pagination")} className="flex items-center justify-between gap-4">
      <Link
        href={hrefForPage(meta.page - 1, searchParams)}
        aria-disabled={!meta.hasPrevious}
        className={linkClass(!meta.hasPrevious)}
      >
        <ChevronLeft aria-hidden="true" />
        {t("previous")}
      </Link>
      <span className="text-muted-foreground text-sm">
        {t("pageOf", { page: meta.page, total: meta.totalPages })}
      </span>
      <Link
        href={hrefForPage(meta.page + 1, searchParams)}
        aria-disabled={!meta.hasNext}
        className={linkClass(!meta.hasNext)}
      >
        {t("next")}
        <ChevronRight aria-hidden="true" />
      </Link>
    </nav>
  );
}
