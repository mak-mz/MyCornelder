"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { CardStatus } from "@/generated/prisma/enums";
import { type ActionResult, failure, success } from "@/lib/actions";
import { writeAudit } from "@/lib/audit";
import { type CurrentUser, requirePermission } from "@/lib/auth/principal";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { type CardPeopleFilters, parseCardFilters } from "./admin-filters";
import { issueCandidates, listTemplateRules, takenSlugs } from "./admin-queries";
import {
  type ConsentAskSummary,
  askWaitingHolders,
  requestConsent,
} from "./consent-notify";
import {
  type AdminCardAction,
  type IssueSummary,
  adminStatusChange,
  canReissue,
  issueSummary,
  planIssue,
} from "./issuing";
import { cardsEnabled } from "./route-deps";
import { randomSlugSuffix, reissueSlug } from "./slug";
import { scheduleWalletSync } from "./wallet/wallet-sync";

/** At most this many cards per bulk issue, so one click cannot run away. */
const MAX_BULK_ISSUE = 1000;

const recordId = z.string().regex(/^[a-z0-9]{1,64}$/i);

/** The list filters the form carries; the status filter does not apply to issuing. */
function filtersFrom(formData: FormData): CardPeopleFilters {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : undefined;
  };
  return parseCardFilters({
    q: field("q"),
    departmentId: field("departmentId"),
    locationId: field("locationId"),
  });
}

function revalidateAdmin(slug?: string): void {
  revalidatePath("/admin/cards", "layout");
  revalidatePath("/profile/card");
  if (slug) revalidatePath(`/c/${slug}`);
}

async function errors() {
  return getTranslations("adminCards.errors");
}

export type { ConsentAskSummary, IssueSummary };

/**
 * Issues draft cards to the ticked people (`mode=selected`, `userId` repeated)
 * or to everyone matching the filters who has none (`mode=all`). People who
 * already have a card are skipped, so repeating it issues nothing new.
 */
export async function issueCardsAction(
  _previous: ActionResult<IssueSummary>,
  formData: FormData,
): Promise<ActionResult<IssueSummary>> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  const selected = formData.get("mode") !== "all";
  const ids = z.array(recordId).max(MAX_BULK_ISSUE).safeParse(formData.getAll("userId"));
  if (!ids.success) return failure(t("generic"));
  if (selected && ids.data.length === 0) return failure(t("noneSelected"));

  const candidates = await issueCandidates(
    filtersFrom(formData),
    selected ? ids.data : undefined,
  );
  const [rules, taken] = await Promise.all([listTemplateRules(), takenSlugs()]);
  const plan = planIssue(candidates, rules, taken);
  // Only cards to create count: people skipped do not use up the limit.
  if (plan.create.length > MAX_BULK_ISSUE) {
    return failure(t("tooMany", { max: MAX_BULK_ISSUE }));
  }

  try {
    const created = await db.businessCard.createManyAndReturn({
      data: plan.create.map((card) => ({ ...card, issuedById: user.id })),
      skipDuplicates: true,
      select: { id: true, userId: true, slug: true },
    });
    await auditIssued(user, created);
    await requestConsent(created.flatMap((card) => (card.userId ? [card.userId] : [])));
    revalidateAdmin();
    return success(issueSummary(plan, created.length));
  } catch (error: unknown) {
    logger.error("cards.issue_failed", error, { count: plan.create.length });
    return failure(t("generic"));
  }
}

async function auditIssued(
  user: CurrentUser,
  cards: readonly { id: string; userId: string | null; slug: string }[],
): Promise<void> {
  try {
    await db.auditLog.createMany({
      data: cards.map((card) => ({
        actorId: user.id,
        action: "cards.issue",
        entityType: "BusinessCard",
        entityId: card.id,
        metadata: { userId: card.userId, slug: card.slug },
      })),
    });
  } catch (error: unknown) {
    // As `writeAudit`: never undo the business action, but never lose it quietly.
    logger.error("audit.write_failed", error, {
      action: "cards.issue",
      count: cards.length,
    });
  }
}

/**
 * Asks everyone whose card waits for consent to review and publish it, except
 * those asked in the last 7 days: the roll-out's request, and later reminders.
 */
export async function askForConsentAction(): Promise<ActionResult<ConsentAskSummary>> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  try {
    if (!(await cardsEnabled())) return failure(t("cardsOff"));
    const summary = await askWaitingHolders();
    await writeAudit({
      actorId: user.id,
      action: "cards.consent.request",
      entityType: "BusinessCard",
      metadata: { ...summary },
    });
    return success(summary);
  } catch (error: unknown) {
    logger.error("cards.consent_request_failed", error);
    return failure(t("generic"));
  }
}

const statusInput = z.object({
  cardId: recordId,
  action: z.enum(["suspend", "restore", "revoke"]),
});

/** Suspends, restores or revokes one card (`adminStatusChange`). */
export async function changeCardStatusAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  const input = statusInput.safeParse({
    cardId: formData.get("cardId"),
    action: formData.get("action"),
  });
  if (!input.success) return failure(t("generic"));
  const { cardId, action } = input.data;

  const card = await db.businessCard.findUnique({
    where: { id: cardId },
    select: { status: true, publishConsentAt: true, slug: true },
  });
  if (!card) return failure(t("notFound"));
  const change = adminStatusChange(card, action as AdminCardAction);
  if (!change.ok) return failure(t("invalidTransition"));

  try {
    // Only if nobody changed the status meanwhile.
    const { count } = await db.businessCard.updateMany({
      where: { id: cardId, status: card.status },
      data: { status: change.status, version: { increment: 1 } },
    });
    if (count === 0) return failure(t("changed"));
    await writeAudit({
      actorId: user.id,
      action: `cards.${action}`,
      entityType: "BusinessCard",
      entityId: cardId,
      metadata: { from: card.status, to: change.status },
    });
    revalidateAdmin(card.slug);
    await scheduleWalletSync(cardId);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("cards.status_change_failed", error, { cardId, action });
    return failure(t("generic"));
  }
}

const templateInput = z.object({ cardId: recordId, templateId: recordId });

/** Moves a card to another live template. */
export async function changeCardTemplateAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  const input = templateInput.safeParse({
    cardId: formData.get("cardId"),
    templateId: formData.get("templateId"),
  });
  if (!input.success) return failure(t("generic"));
  const { cardId, templateId } = input.data;

  const [card, template] = await Promise.all([
    db.businessCard.findUnique({
      where: { id: cardId },
      select: { templateId: true, slug: true, status: true },
    }),
    db.cardTemplate.findFirst({ where: { id: templateId, archivedAt: null } }),
  ]);
  if (!card) return failure(t("notFound"));
  if (!template) return failure(t("templateNotFound"));
  if (card.status === "REVOKED") return failure(t("invalidTransition"));
  if (card.templateId === templateId) return success(undefined);

  try {
    const { count } = await db.businessCard.updateMany({
      where: { id: cardId, templateId: card.templateId, status: { not: "REVOKED" } },
      data: { templateId, version: { increment: 1 } },
    });
    if (count === 0) return failure(t("changed"));
    await writeAudit({
      actorId: user.id,
      action: "cards.template.change",
      entityType: "BusinessCard",
      entityId: cardId,
      metadata: { from: card.templateId, to: templateId },
    });
    revalidateAdmin(card.slug);
    await scheduleWalletSync(cardId);
    return success(undefined);
  } catch (error: unknown) {
    logger.error("cards.template_change_failed", error, { cardId, templateId });
    return failure(t("generic"));
  }
}

interface ReissueSource {
  id: string;
  status: CardStatus;
  templateId: string;
  overrides: Prisma.JsonValue;
  userId: string;
}

/**
 * Revokes and detaches the old card and creates the new one, in one
 * transaction. Throws `StaleCardError` if the card changed since it was read.
 */
function replaceCard(
  source: ReissueSource,
  slug: string,
  issuerId: string,
): Promise<string> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.businessCard.updateMany({
      where: { id: source.id, userId: source.userId, status: source.status },
      data: { userId: null, status: "REVOKED", version: { increment: 1 } },
    });
    if (count === 0) throw new StaleCardError();
    const created = await tx.businessCard.create({
      data: {
        userId: source.userId,
        templateId: source.templateId,
        slug,
        overrides: source.overrides ?? {},
        issuedById: issuerId,
      },
      select: { id: true },
    });
    return created.id;
  });
}

/**
 * Gives the holder a new card at a new, unguessable address. The old card is
 * revoked and detached from the holder but kept, so its address stays taken
 * and old printed QR codes answer "not found". The new card starts as a draft:
 * the holder publishes it again. Suspended cards are not reissued (`canReissue`).
 */
export async function reissueCardAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  const cardId = recordId.safeParse(formData.get("cardId"));
  if (!cardId.success) return failure(t("generic"));

  const card = await db.businessCard.findUnique({
    where: { id: cardId.data },
    select: {
      id: true,
      slug: true,
      status: true,
      templateId: true,
      overrides: true,
      userId: true,
      user: { select: { email: true, profile: { select: { displayName: true } } } },
    },
  });
  if (!card?.userId || !card.user) return failure(t("notFound"));
  if (!canReissue(card.status)) return failure(t("suspendedReissue"));
  const holderId = card.userId;
  const slug = reissueSlug(
    card.user.profile?.displayName ?? card.user.email,
    await takenSlugs(),
    randomSlugSuffix,
  );

  let newCardId: string;
  try {
    newCardId = await replaceCard({ ...card, userId: holderId }, slug, user.id);
  } catch (error: unknown) {
    if (error instanceof StaleCardError) return failure(t("changed"));
    logger.error("cards.reissue_failed", error, { cardId: card.id });
    return failure(t("generic"));
  }

  await auditReissue(user, {
    oldCardId: card.id,
    newCardId,
    holderId,
    oldSlug: card.slug,
    newSlug: slug,
  });
  revalidateAdmin(card.slug);
  // The old card's pass expires; the new card has none until its holder adds it.
  await scheduleWalletSync(card.id);
  redirect(`/admin/cards/${newCardId}?reissued=1`);
}

/** One entry on each card, so both histories show the reissue. */
async function auditReissue(
  user: CurrentUser,
  ids: {
    oldCardId: string;
    newCardId: string;
    holderId: string;
    oldSlug: string;
    newSlug: string;
  },
): Promise<void> {
  const metadata = { userId: ids.holderId, oldSlug: ids.oldSlug, newSlug: ids.newSlug };
  await writeAudit({
    actorId: user.id,
    action: "cards.reissue",
    entityType: "BusinessCard",
    entityId: ids.oldCardId,
    metadata: { ...metadata, newCardId: ids.newCardId },
  });
  await writeAudit({
    actorId: user.id,
    action: "cards.issue",
    entityType: "BusinessCard",
    entityId: ids.newCardId,
    metadata: { ...metadata, reissuedFrom: ids.oldCardId },
  });
}

class StaleCardError extends Error {}

/**
 * Sends the card's current content to its wallet passes again, for a pass
 * that looks out of date (a sync that failed is otherwise retried only on the
 * next change). Runs after the response, like every sync.
 */
export async function resyncCardWalletsAction(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requirePermission("cards:issue");
  const t = await errors();
  const cardId = recordId.safeParse(formData.get("cardId"));
  if (!cardId.success) return failure(t("generic"));
  const card = await db.businessCard.findUnique({
    where: { id: cardId.data },
    select: { id: true },
  });
  if (!card) return failure(t("notFound"));
  if (!(await scheduleWalletSync(card.id))) return failure(t("walletsOff"));
  await writeAudit({
    actorId: user.id,
    action: "cards.card.wallet_resync",
    entityType: "BusinessCard",
    entityId: card.id,
  });
  return success(undefined);
}
