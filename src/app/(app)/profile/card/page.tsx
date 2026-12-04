import { IdCard } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { CardConsent } from "@/components/cards/card-consent";
import { CardShare } from "@/components/cards/card-share";
import { MyCardEditor } from "@/components/cards/my-card-editor";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { CardStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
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
import { cardsBaseUrl, cardsEnabled } from "@/modules/cards/route-deps";
import { fieldsSchema } from "@/modules/cards/schemas";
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

const STATUS_BADGE: Readonly<Record<CardStatus, BadgeProps["variant"]>> = {
  DRAFT: "neutral",
  ACTIVE: "success",
  SUSPENDED: "warning",
  REVOKED: "danger",
};

async function requestOrigin(): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "localhost:3000";
  const proto = list.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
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

/** "My card": the employee's own business card, its preview and how to share it. */
export default async function MyCardPage() {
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
  const published = isPublished(record);
  const url = cardUrl(cardsBaseUrl(await requestOrigin()), record.slug);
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
        <Badge variant={STATUS_BADGE[record.status]}>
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
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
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
