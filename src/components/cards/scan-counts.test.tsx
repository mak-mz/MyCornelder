import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import pt from "../../../messages/pt.json";
import { summariseSources } from "@/modules/cards/scan-stats";
import { ScanCountsTable, ScanGroupsTable } from "./scan-counts";

function render(node: ReactNode, locale: "en" | "pt" = "en"): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === "en" ? en : pt}>
      {node}
    </NextIntlClientProvider>,
  );
}

const COUNTS = {
  recent: summariseSources([{ source: "QR", count: 3 }]),
  year: summariseSources([
    { source: "QR", count: 12 },
    { source: "WALLET", count: 4 },
  ]),
};

describe("ScanCountsTable", () => {
  it("shows each source for the last 30 days and 12 months, with totals", () => {
    const html = render(<ScanCountsTable counts={COUNTS} />);
    expect(html).toContain("Last 30 days");
    expect(html).toContain("Last 12 months");
    expect(html).toMatch(/QR code<\/td><td[^>]*>3<\/td><td[^>]*>12</);
    expect(html).toMatch(/Wallet pass<\/td><td[^>]*>0<\/td><td[^>]*>4</);
    expect(html).toMatch(/Total<\/td><td[^>]*>3<\/td><td[^>]*>16</);
  });

  it("speaks Portuguese", () => {
    expect(render(<ScanCountsTable counts={COUNTS} />, "pt")).toContain(
      "Últimos 30 dias",
    );
  });
});

describe("ScanGroupsTable", () => {
  it("lists each group with its cards and scans", () => {
    const html = render(
      <ScanGroupsTable
        heading="Department"
        emptyName="No department"
        groups={[
          { key: "d1", name: "Operações", cards: 2, recent: 1, year: 5 },
          { key: null, name: null, cards: 1, recent: 0, year: 1 },
        ]}
      />,
    );
    expect(html).toContain("Department");
    expect(html).toMatch(/Operações<\/td><td[^>]*>2<\/td><td[^>]*>1<\/td><td[^>]*>5</);
    expect(html).toContain("No department");
  });

  it("says so when nothing was scanned", () => {
    const html = render(<ScanGroupsTable heading="Template" emptyName="-" groups={[]} />);
    expect(html).toContain("No scans in the last 12 months.");
  });
});
