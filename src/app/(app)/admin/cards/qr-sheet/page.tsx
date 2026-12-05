import { QrCode } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PrintButton } from "@/components/cards/admin/print-button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { Locale } from "@/i18n/request";
import { requirePermission } from "@/lib/auth/principal";
import type { SearchParam } from "@/lib/search-params";
import { parseCardFilters } from "@/modules/cards/admin-filters";
import { listPrintableCards } from "@/modules/cards/admin-queries";
import { qrFrameText } from "@/modules/cards/template-designer";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("adminCards.qrSheet");
  return { title: t("title") };
}

/**
 * Published cards' QR codes with names, for printing. Only `[data-print-root]`
 * is printed (see globals.css), so the app shell stays off the paper.
 */
export default async function QrSheetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchParam>>;
}) {
  await requirePermission("cards:issue");
  const filters = parseCardFilters(await searchParams);
  const [t, tCard, cards, locale] = await Promise.all([
    getTranslations("adminCards.qrSheet"),
    getTranslations("adminCards.card"),
    listPrintableCards(filters),
    getLocale(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={cards.length > 0 ? <PrintButton label={t("print")} /> : null}
      />
      {cards.length === 0 ? (
        <EmptyState icon={QrCode} title={t("empty")} />
      ) : (
        <ul
          data-print-root
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-3"
        >
          {cards.map((card) => {
            const name = card.user?.profile?.displayName ?? card.slug;
            const frameText = qrFrameText(card.template.qr, locale as Locale);
            return (
              <li
                key={card.slug}
                className="border-border flex break-inside-avoid flex-col items-center gap-2 rounded-md border bg-white p-3 text-center text-black"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- served by our own QR route */}
                <img
                  src={`/api/cards/${card.slug}/qr.svg`}
                  alt={tCard("qrAlt", { name })}
                  width={160}
                  height={160}
                  className="size-40"
                />
                {frameText ? (
                  <span className="text-xs font-medium">{frameText}</span>
                ) : null}
                <span className="text-sm font-semibold">{name}</span>
                {card.user?.profile?.jobTitle ? (
                  <span className="text-xs">{card.user.profile.jobTitle}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
