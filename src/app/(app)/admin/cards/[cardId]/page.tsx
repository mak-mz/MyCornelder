import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { CardAdminControls } from "@/components/cards/admin/card-admin-controls";
import { CardWalletStatus } from "@/components/cards/admin/card-wallet-status";
import { CARD_STATUS_BADGE } from "@/components/cards/card-status";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { findCardForAdmin, listTemplateOptions } from "@/modules/cards/admin-queries";
import {
  type AdminCardAction,
  adminStatusChange,
  canReissue,
} from "@/modules/cards/issuing";
import { cardUrl } from "@/modules/cards/qr";
import { pageCardsBaseUrl } from "@/modules/cards/route-deps";
import { isCardSlug } from "@/modules/cards/slug";

type Params = Promise<{ cardId: string }>;

const ACTIONS: readonly AdminCardAction[] = ["suspend", "restore", "revoke"];

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  await requirePermission("cards:issue");
  const { cardId } = await params;
  const [t, card] = await Promise.all([
    getTranslations("adminCards.card"),
    findCardForAdmin(cardId),
  ]);
  return { title: t("title", { name: card?.user?.profile?.displayName ?? "—" }) };
}

export default async function AdminCardPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Promise<{ reissued?: string }>;
}) {
  await requirePermission("cards:issue");
  const { cardId } = await params;
  const [card, templates, t, tStatus, format, { reissued }] = await Promise.all([
    findCardForAdmin(cardId),
    listTemplateOptions(),
    getTranslations("adminCards.card"),
    getTranslations("adminCards.status"),
    getFormatter(),
    searchParams,
  ]);
  if (!card || !isCardSlug(card.slug)) notFound();

  const name = card.user?.profile?.displayName ?? card.user?.email ?? "—";
  const baseUrl = await pageCardsBaseUrl();
  const url = cardUrl(baseUrl, card.slug);
  const actions = ACTIONS.filter((action) => adminStatusChange(card, action).ok);
  const date = (value: Date) => format.dateTime(value, { dateStyle: "long" });
  const issuer = card.issuedBy?.profile?.displayName ?? card.issuedBy?.email;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/cards/people"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <PageHeader
        title={t("title", { name })}
        description={card.user?.profile?.jobTitle ?? undefined}
      />
      {reissued ? <Alert variant="success">{t("reissued")}</Alert> : null}
      {card.user ? null : <Alert variant="info">{t("detached")}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card>
          <CardContent className="space-y-6 pt-6">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="text-muted-foreground">{t("status")}</dt>
              <dd className="flex flex-wrap items-center gap-2">
                <Badge variant={CARD_STATUS_BADGE[card.status]}>
                  {tStatus(card.status)}
                </Badge>
                <span>
                  {card.publishConsentAt
                    ? t("published", { date: date(card.publishConsentAt) })
                    : t("notPublished")}
                </span>
              </dd>
              <dt className="text-muted-foreground">{t("address")}</dt>
              <dd className="break-all">{url}</dd>
              <dt className="text-muted-foreground">{t("nfcAddress")}</dt>
              <dd>
                <span className="block break-all">
                  {cardUrl(baseUrl, card.slug, "nfc")}
                </span>
                <span className="text-muted-foreground block">{t("nfcHint")}</span>
              </dd>
              <dt className="text-muted-foreground">{t("template")}</dt>
              <dd>{card.template.name}</dd>
              {issuer ? (
                <dd className="text-muted-foreground sm:col-span-2">
                  {t("issuedBy", { name: issuer, date: date(card.createdAt) })}
                </dd>
              ) : null}
            </dl>
            {card.user ? (
              <CardAdminControls
                cardId={card.id}
                holderName={name}
                actions={actions}
                canReissue={canReissue(card.status)}
                templateId={card.templateId}
                templates={templates}
              />
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 pt-6">
            <h2 className="text-base font-semibold">{t("qr")}</h2>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our own QR route */}
            <img
              src={`/api/cards/${card.slug}/qr.svg`}
              alt={t("qrAlt", { name })}
              width={256}
              height={256}
              className="border-border w-full rounded-md border bg-white p-2"
            />
            <div className="flex flex-wrap gap-3 text-sm">
              <a
                href={`/api/cards/${card.slug}/qr.png`}
                className="text-primary hover:underline"
              >
                {t("downloadPng")}
              </a>
              <a
                href={`/api/cards/${card.slug}/qr.svg`}
                className="text-primary hover:underline"
              >
                {t("downloadSvg")}
              </a>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-start-2">
          <CardContent className="pt-6">
            <CardWalletStatus
              cardId={card.id}
              googleSaved={card.googleObjectId !== null}
              appleDevices={card._count.registrations}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
