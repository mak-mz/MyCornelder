import { ExternalLink, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import type { RosterTable as RosterTableData } from "@/modules/oncall/pdf-table";
import { RosterTable } from "./roster-table";

interface RosterMediaProps {
  kind: string;
  url: string;
  /** Read out for the image, e.g. "On-call table, week of 9–15 Nov". */
  alt: string;
  /** For a PDF: the table read from it, shown instead of the file. */
  table: RosterTableData | null;
}

/**
 * The on-call table as published. A PDF is shown as the table read from it
 * (the site forbids framing, so the file itself opens in a new tab); an image
 * is shown at full width.
 */
export async function RosterMedia({ kind, url, alt, table }: RosterMediaProps) {
  const t = await getTranslations("onCall");

  if (kind === "pdf") {
    const openPdf = (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        <FileText aria-hidden="true" />
        {t("openPdf")}
      </a>
    );
    if (table) {
      return (
        <div className="space-y-2">
          <RosterTable table={table} />
          {openPdf}
        </div>
      );
    }
    return (
      <div className="border-border bg-surface flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
        <p className="text-muted-foreground text-sm">{t("pdfUnreadable")}</p>
        {openPdf}
      </div>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group border-border block overflow-hidden rounded-lg border bg-white"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
      <img src={url} alt={alt} className="w-full" />
      <span className="text-muted-foreground group-hover:text-foreground flex items-center gap-1.5 border-t px-3 py-2 text-xs">
        <ExternalLink className="size-3.5" aria-hidden="true" />
        {t("openImage")}
      </span>
    </a>
  );
}
