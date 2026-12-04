import { IdCard } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CardConsent } from "@/components/cards/card-consent";
import { CardShare } from "@/components/cards/card-share";
import { CARD_STATUS_BADGE } from "@/components/cards/card-status";
import { MyCardEditor } from "@/components/cards/my-card-editor";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ScanCountsTable } from "@/components/cards/scan-counts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import type { SearchParam } from "@/lib/search-params";
import type { Locale } from "@/i18n/request";
import { can } from "@/modules/authorization/policy";
import { CARD_ORGANISATION } from "@/modules/cards/defaults";
import {
  type EmailSignature,
  editableFields,
  emailSignature,
  isLockedByAdmin,
} from "@/modules/cards/my-card";
import { isPubliclyVisible } from "@/modules/cards/privacy";
import { cardUrl } from "@/modules/cards/qr";
import { findOwnCardRecord } from "@/modules/cards/queries";
import { ownCardScans } from "@/modules/cards/scan-queries";
import type { PeriodSummaries } from "@/modules/cards/scan-stats";
import { cardsEnabled, pageCardsBaseUrl } from "@/modules/cards/route-deps";
import { appleWalletAvailable } from "@/modules/cards/wallet/apple-deps";
import { googleWalletAvailable } from "@/modules/cards/wallet/google-deps";
import { fieldsSchema } from "@/modules/cards/schemas";
import { getBooleanSetting } from "@/modules/settings/service";
import {
  type CardRecord,
  type ResolvedRecord,
  resolveRecord,
} from "@/modules/cards/view";
import { ProfileTabs } from "../profile-tabs";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("myCard");
  return { title: t("title") };
}

function fieldName(resolved: ResolvedRecord, source: string): string | undefined {
  return resolved.card.fields.find((field) => field.source === source)?.value;
}

function isPublished(record: CardRecord): boolean {
  return isPubliclyVisible({
    status: record.status,
    publishConsentAt: record.publishConsentAt,
    userId: record.userId,
    holderActive: true,
  });
}

const WALLET_NOTICES = ["unavailable", "failed"] as const;
type WalletNotice = (typeof WALLET_NOTICES)[number];

/** `?wallet=` set by the wallet routes when it sends the holder back. */
function walletNotice(value: SearchParam): WalletNotice | null {
  return WALLET_NOTICES.find((notice) => notice === value) ?? null;
}

/** "My card": the employee's own business card, its preview and how to share it. */
export default async function MyCardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, SearchParam>>;
}) {
  const user = await requirePermission("cards:view_own");
  if (!(await cardsEnabled())) notFound();
  const [record, t, locale, format] = await Promise.all([
    findOwnCardRecord(user.id),
    getTranslations("myCard"),
    getLocale() as Promise<Locale>,
    getFormatter(),
  ]);
  const header = (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <ProfileTabs current="card" />
    </>
  );
  if (!record) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <EmptyState
          icon={IdCard}
          title={t("noCardTitle")}
          description={t("noCardDescription")}
        />
      </div>
    );
  }

  const resolved = resolveRecord(record, locale);
  const fields = fieldsSchema.safeParse(record.template.fields);
  if (!resolved || !fields.success) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <Alert variant="danger">{t("errors.generic")}</Alert>
      </div>
    );
  }

  const canEdit = can(user.principal, "cards:edit_own");
  const notice = walletNotice((await searchParams).wallet);
  const published = isPublished(record);
  // Shared by the holder (link, e-mail signature): counted as a "link" scan.
  const url = cardUrl(await pageCardsBaseUrl(), record.slug, "link");
  const signature = safeSignature(() =>
    emailSignature({
      name: fieldName(resolved, "profile.displayName") ?? user.displayName,
      title: fieldName(resolved, "profile.jobTitle"),
      department: fieldName(resolved, "department.name"),
      organisation: CARD_ORGANISATION,
      cardUrl: url,
      linkLabel: t("share.signatureLink"),
      colour: resolved.card.brand.primaryColor,
    }),
  );
  if (!signature) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        {header}
        <Alert variant="danger">{t("errors.generic")}</Alert>
      </div>
    );
  }
  const scans = await ownScans(record.id);
  const requiredLabels = Object.fromEntries(
    fields.data
      .filter((field) => field.required)
      .map((field) => [field.key, field.label[locale]]),
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {header}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">{t("status.label")}</span>
        <Badge variant={CARD_STATUS_BADGE[record.status]}>
          {t(`status.${record.status}`)}
        </Badge>
        <span>{published ? t("visibility.public") : t("visibility.hidden")}</span>
        {published ? (
          <a
            href={url}
            className="text-primary break-all underline-offset-4 hover:underline"
          >
            {url}
          </a>
        ) : null}
      </div>
      {notice ? (
        <Alert variant={notice === "failed" ? "danger" : "warning"}>
          {t(`share.wallet.${notice}`)}
        </Alert>
      ) : null}

      <MyCardEditor
        record={record}
        locale={locale}
        editable={editableFields(fields.data)}
        canEdit={canEdit}
        requiredLabels={requiredLabels}
      />

      <div className="grid gap-6 md:grid-cols-2">
        {canEdit ? (
          <Card>
            <CardContent className="pt-6">
              <CardConsent
                locked={isLockedByAdmin(record.status)}
                consentAt={record.publishConsentAt?.toISOString() ?? null}
                consentDate={
                  record.publishConsentAt
                    ? format.dateTime(record.publishConsentAt, { dateStyle: "long" })
                    : null
                }
              />
            </CardContent>
          </Card>
        ) : null}
        <Card>
          <CardContent className="pt-6">
            <CardShare
              slug={record.slug}
              cardUrl={url}
              signature={signature}
              published={published}
              googleWallet={googleWalletAvailable()}
              appleWallet={appleWalletAvailable()}
            />
          </CardContent>
        </Card>
      </div>

      {scans ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("scans.title")}</CardTitle>
            <p className="text-muted-foreground text-sm">{t("scans.description")}</p>
          </CardHeader>
          <CardContent>
            <ScanCountsTable counts={scans} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/**
 * The holder's scan counts, while counting is on. A failed read hides the
 * section rather than the whole page.
 */
async function ownScans(cardId: string): Promise<PeriodSummaries | null> {
  try {
    if (!(await getBooleanSetting("cards.scanAnalytics"))) return null;
    return await ownCardScans(cardId);
  } catch (error: unknown) {
    logger.error("cards.own_scans_failed", error, { cardId });
    return null;
  }
}

/**
 * The signature needs an http(s) card address. A misconfigured base URL
 * should show an error on this page, not fail the whole request.
 */
function safeSignature(build: () => EmailSignature): EmailSignature | null {
  try {
    return build();
  } catch (error: unknown) {
    logger.error("cards.signature_failed", error);
    return null;
  }
}
