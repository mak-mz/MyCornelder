import { ExternalLink, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";

interface RosterMediaProps {
  kind: string;
  url: string;
  /** Read out for the image, e.g. "On-call table, week of 9–15 Nov". */
  alt: string;
}

/** The on-call table as published: the image at full width, or the PDF inline. */
export async function RosterMedia({ kind, url, alt }: RosterMediaProps) {
  const t = await getTranslations("onCall");

  if (kind === "pdf") {
    return (
      <div className="space-y-2">
        <iframe
          src={url}
          title={alt}
          className="border-border h-[75vh] w-full rounded-lg border bg-white"
        />
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <FileText aria-hidden="true" />
          {t("openPdf")}
        </a>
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
