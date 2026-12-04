import type { Metadata } from "next";
import { headers } from "next/headers";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import { PublicCardView } from "@/components/cards/public-card-view";
import { getCurrentUser } from "@/lib/auth/principal";
import type { Locale } from "@/i18n/request";
import { parseCardLocale } from "@/modules/cards/public-routes";
import { findPublicCard } from "@/modules/cards/queries";
import { recordCardScan } from "@/modules/cards/scan-store";
import { isLikelyBot, parseScanSource } from "@/modules/cards/scans";
import {
  allowPublicCardRequest,
  cardsEnabled,
  clientKey,
} from "@/modules/cards/route-deps";
import type { PublicCard } from "@/modules/cards/view";

interface CardPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lang?: string | string[]; s?: string | string[] }>;
}

/** Fresh on every request: a withdrawn card must disappear at once. */
export const dynamic = "force-dynamic";

const RATE_LIMITED = "rate-limited";

/**
 * Shared by the metadata and the page (React `cache`), so a request is counted
 * once against the rate limit and a throttled client causes no query at all.
 */
const loadCard = cache(
  async (
    slug: string,
    locale: Locale,
  ): Promise<PublicCard | typeof RATE_LIMITED | null> => {
    if (!allowPublicCardRequest(await headers())) return RATE_LIMITED;
    if (!(await cardsEnabled())) return null;
    return findPublicCard(slug, locale);
  },
);

async function pageInput({ params, searchParams }: CardPageProps) {
  const [{ slug }, { lang, s }] = await Promise.all([params, searchParams]);
  const locale = parseCardLocale(Array.isArray(lang) ? lang[0] : lang);
  return { slug, locale, source: parseScanSource(s) };
}

export async function generateMetadata(props: CardPageProps): Promise<Metadata> {
  const { slug, locale } = await pageInput(props);
  const t = await getTranslations({ locale, namespace: "cardPublic" });
  const loaded = await loadCard(slug, locale);
  const card = loaded === RATE_LIMITED ? null : loaded;
  const name = card?.fields.find(
    (field) => field.source === "profile.displayName",
  )?.value;
  return {
    title: name ? t("metaTitle", { name }) : t("unavailableTitle"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

/** Public business card (CdM Cards): opened from a QR code, NFC tag or link. */
export default async function CardPage(props: CardPageProps) {
  const { slug, locale, source } = await pageInput(props);
  const t = await getTranslations({ locale, namespace: "cardPublic" });
  const card = await loadCard(slug, locale);
  // A page cannot set its status: this answers 200, but is never cached or indexed.
  if (card === RATE_LIMITED) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <p>{t("tooManyRequests")}</p>
      </main>
    );
  }
  if (!card) notFound();

  const [viewer, app, requestHeaders] = await Promise.all([
    getCurrentUser(),
    getTranslations({ locale, namespace: "app" }),
    headers(),
  ]);
  const isOwner = viewer?.id === card.ownerId;
  // Counted once the page is sent. Not a scan: the holder opening their own
  // card, a crawler or a link preview. Headers are read now: gone in `after`.
  if (source && !isOwner && !isLikelyBot(requestHeaders.get("user-agent"))) {
    const visitor = clientKey(requestHeaders);
    after(() => recordCardScan({ cardId: card.id, source, visitor }));
  }
  return (
    <main>
      <PublicCardView
        card={card}
        locale={locale}
        isOwner={isOwner}
        labels={{
          saveContact: t("saveContact"),
          language: t("language"),
          ownerNotice: t("ownerNotice"),
          qrPng: t("qrPng"),
          qrSvg: t("qrSvg"),
          walletHint: t("walletHint"),
          company: app("company"),
        }}
      />
    </main>
  );
}
