import "server-only";
import { getDocumentProxy } from "unpdf";
import { logger } from "@/lib/logger";
import {
  type PdfLink,
  type PdfTextItem,
  type RosterTable,
  parseRosterTable,
} from "./pdf-table";

/**
 * The table in an uploaded on-call PDF (first page), or null when the file is
 * not the expected sheet. Never throws: the PDF itself is still published.
 */
export async function readRosterPdf(bytes: Uint8Array): Promise<RosterTable | null> {
  try {
    // pdf.js may transfer the buffer it is given; keep the caller's copy intact.
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const page = await pdf.getPage(1);
    const [{ items }, annotations] = await Promise.all([
      page.getTextContent(),
      page.getAnnotations(),
    ]);
    const text: PdfTextItem[] = items.flatMap((item) =>
      "str" in item && item.str.trim()
        ? [
            {
              text: item.str,
              x: item.transform[4] as number,
              y: item.transform[5] as number,
            },
          ]
        : [],
    );
    const links: PdfLink[] = (annotations as { url?: string; rect?: number[] }[]).flatMap(
      (annotation) =>
        annotation.url?.startsWith("http") && annotation.rect
          ? [{ url: annotation.url, rect: annotation.rect }]
          : [],
    );
    return parseRosterTable(text, links);
  } catch (error: unknown) {
    logger.warn("oncall.pdf_unreadable", { error: String(error) });
    return null;
  }
}
