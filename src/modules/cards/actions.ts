"use server";

import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { type ActionResult, failure, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { type CurrentUser, requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/request";
import { logger } from "@/lib/logger";
import { getBooleanSetting } from "@/modules/settings/service";
import { consentChange } from "./my-card";
import { findOwnCardRecord } from "./queries";
import { fieldsSchema, mergeOverrides } from "./schemas";
import { type CardRecord, resolveRecord } from "./view";
import { scheduleGoogleWalletSync } from "./wallet/google-deps";

/** Form inputs for card fields are named `field.<key>`. */
const FIELD_PREFIX = "field.";

function submittedFields(formData: FormData): Record<string, string> {
  return Object.fromEntries(
    [...formData.entries()]
      .filter(
        ([name, value]) => name.startsWith(FIELD_PREFIX) && typeof value === "string",
      )
      .map(([name, value]) => [name.slice(FIELD_PREFIX.length), value as string]),
  );
}

type OwnCard = { user: CurrentUser; record: CardRecord };

/** The signed-in holder and their card, or a translated reason why not. */
async function ownCard(): Promise<OwnCard | { error: string }> {
  const user = await requirePermission("cards:edit_own");
  const t = await getTranslations("myCard.errors");
  if (!(await getBooleanSetting("cards.enabled"))) return { error: t("disabled") };
  const record = await findOwnCardRecord(user.id);
  if (!record) return { error: t("noCard") };
  return { user, record };
}

function revalidateCard(slug: string): void {
  revalidatePath("/profile/card");
  revalidatePath(`/c/${slug}`);
}

/** Saves the fields the template lets the holder fill in (`mergeOverrides`). */
export async function saveMyCardAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const own = await ownCard();
  if ("error" in own) return failure(own.error);
  const { user, record } = own;
  const t = await getTranslations("myCard.errors");

  const fields = fieldsSchema.safeParse(record.template.fields);
  if (!fields.success) return failure(t("generic"));
  const merged = mergeOverrides({
    raw: submittedFields(formData),
    existing: record.overrides,
    fields: fields.data,
    editor: "employee",
  });
  if (!merged.ok) {
    const fieldErrors = Object.fromEntries(
      Object.entries(merged.errors).map(([key, code]) => [key, [code]]),
    );
    return failure(t("invalid"), fieldErrors);
  }

  try {
    await db.businessCard.update({
      where: { id: record.id },
      data: { overrides: merged.value, version: { increment: 1 } },
    });
    await writeAudit({
      actorId: user.id,
      action: "cards.overrides.update",
      entityType: "BusinessCard",
      entityId: record.id,
      metadata: { keys: Object.keys(merged.value) },
    });
    revalidateCard(record.slug);
    await scheduleGoogleWalletSync(record.id);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("cards.overrides_update_failed", error, { cardId: record.id });
    return failure(t("generic"));
  }
}

/** Publishes the card (`consent=yes`) or withdraws consent (`consent=no`). */
export async function setMyCardConsentAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const own = await ownCard();
  if ("error" in own) return failure(own.error);
  const { user, record } = own;
  const t = await getTranslations("myCard.errors");

  const consent = formData.get("consent") === "yes";
  const resolved = resolveRecord(record, (await getLocale()) as Locale);
  if (!resolved) return failure(t("generic"));
  const change = consentChange(record, consent, new Date(), resolved.missingRequired);
  if (!change.ok) return failure(t(change.error));
  if ("unchanged" in change) return success(undefined);

  try {
    // Written only if the card is still as read: an administrator who
    // suspended it meanwhile must not be overruled.
    const { count } = await db.businessCard.updateMany({
      where: {
        id: record.id,
        status: record.status,
        publishConsentAt: record.publishConsentAt,
      },
      data: { ...change.value, version: { increment: 1 } },
    });
    if (count === 0) return failure(t("changed"));
    await writeAudit({
      actorId: user.id,
      action: consent ? "cards.consent.grant" : "cards.consent.withdraw",
      entityType: "BusinessCard",
      entityId: record.id,
      metadata: {
        from: record.status,
        to: "status" in change.value ? change.value.status : record.status,
      },
    });
    revalidateCard(record.slug);
    await scheduleGoogleWalletSync(record.id);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("cards.consent_update_failed", error, { cardId: record.id });
    return failure(t("generic"));
  }
}
