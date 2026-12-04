import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/request";
import { type CardQr, qrSchema } from "./schemas";
import { parseCardLocale } from "./public-routes";
import { isCardSlug } from "./slug";
import { type CardRecord, type PublicCard, toPublicCard } from "./view";
import type { ApplePassCard } from "./wallet/apple-pass";
import type { UpdatedSerial } from "./wallet/apple-service";
import type { GoogleSyncCard } from "./wallet/google-sync";
import { type WalletScope, walletScopeWhere } from "./wallet/sync-runner";

const CARD_SELECT = {
  id: true,
  slug: true,
  status: true,
  publishConsentAt: true,
  userId: true,
  updatedAt: true,
  overrides: true,
  template: { select: { brand: true, fields: true, qr: true, wallet: true } },
  user: {
    select: {
      email: true,
      status: true,
      deletedAt: true,
      profile: {
        select: {
          displayName: true,
          firstName: true,
          lastName: true,
          jobTitle: true,
          mobilePhone: true,
          phoneExt: true,
          showMobilePhone: true,
          photoKey: true,
          department: { select: { name: true } },
          location: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.BusinessCardSelect;

async function findCardRecord(slug: string): Promise<CardRecord | null> {
  if (!isCardSlug(slug)) return null;
  return db.businessCard.findUnique({ where: { slug }, select: CARD_SELECT });
}

/** The signed-in employee's own card, whatever its status. */
export async function findOwnCardRecord(userId: string): Promise<CardRecord | null> {
  return db.businessCard.findUnique({ where: { userId }, select: CARD_SELECT });
}

/** The card at `/c/{slug}` if the public may see it, else null. */
export async function findPublicCard(
  slug: string,
  locale: Locale,
): Promise<PublicCard | null> {
  const record = await findCardRecord(slug);
  return record ? toPublicCard(record, locale) : null;
}

export interface CardForQr {
  ownerId: string | null;
  slug: string;
  qr: CardQr;
}

/** Any card with this slug, whatever its status; the caller checks who may see it. */
export async function findCardForQr(slug: string): Promise<CardForQr | null> {
  if (!isCardSlug(slug)) return null;
  const card = await db.businessCard.findUnique({
    where: { slug },
    select: { userId: true, slug: true, template: { select: { qr: true } } },
  });
  if (!card) return null;
  const qr = qrSchema.safeParse(card.template.qr);
  return qr.success ? { ownerId: card.userId, slug: card.slug, qr: qr.data } : null;
}

const WALLET_SELECT = {
  ...CARD_SELECT,
  googleObjectId: true,
  appleSerial: true,
  user: { select: { ...CARD_SELECT.user.select, locale: true } },
} satisfies Prisma.BusinessCardSelect;

/** A card with its wallet identifiers and its holder's language. */
export interface WalletCard extends GoogleSyncCard, ApplePassCard {}

async function findWalletCard(
  where: Prisma.BusinessCardWhereUniqueInput,
): Promise<WalletCard | null> {
  const card = await db.businessCard.findUnique({ where, select: WALLET_SELECT });
  if (!card) return null;
  const { googleObjectId, appleSerial, ...record } = card;
  return {
    id: card.id,
    record,
    googleObjectId,
    appleSerial,
    locale: parseCardLocale(card.user?.locale),
  };
}

/** For `syncGoogleCard` and the Apple pushes. */
export const findCardForWalletSync = (cardId: string): Promise<WalletCard | null> =>
  findWalletCard({ id: cardId });

/** The signed-in holder's card, for "Add to Apple Wallet". */
export const findOwnWalletCard = (userId: string): Promise<WalletCard | null> =>
  findWalletCard({ userId });

/** The card behind an Apple pass, for Wallet's update requests. */
export const findWalletCardBySerial = (serial: string): Promise<WalletCard | null> =>
  findWalletCard({ appleSerial: serial });

/** Notes the card's Google Wallet object the first time the holder saves it. */
export async function rememberGoogleObject(
  cardId: string,
  objectId: string,
): Promise<void> {
  await db.businessCard.updateMany({
    where: { id: cardId, googleObjectId: null },
    data: { googleObjectId: objectId },
  });
}

/** The ids of the cards a change reaches that have a wallet pass to update. */
export async function findWalletCardIds(scope: WalletScope): Promise<string[]> {
  const cards = await db.businessCard.findMany({
    where: walletScopeWhere(scope),
    select: { id: true },
  });
  return cards.map((card) => card.id);
}

/** A holder's own devices; more is someone replaying the pass's token. */
const MAX_DEVICES_PER_CARD = 20;

/** Drops the card's oldest other registrations so a new device fits under the cap. */
async function makeRoomForDevice(cardId: string, deviceLibraryId: string): Promise<void> {
  const others = await db.walletRegistration.findMany({
    where: { cardId, deviceLibraryId: { not: deviceLibraryId } },
    orderBy: { createdAt: "desc" },
    skip: MAX_DEVICES_PER_CARD - 1,
    select: { id: true },
  });
  if (others.length === 0) return;
  await db.walletRegistration.deleteMany({
    where: { id: { in: others.map((row) => row.id) } },
  });
}

/**
 * Notes that this iPhone holds the card's pass. True when it is new; a known
 * device only has its push token refreshed. Safe when Wallet retries at once.
 */
export async function registerAppleDevice(
  cardId: string,
  deviceLibraryId: string,
  pushToken: string,
): Promise<boolean> {
  await makeRoomForDevice(cardId, deviceLibraryId);
  const { count } = await db.walletRegistration.createMany({
    data: [{ cardId, deviceLibraryId, pushToken }],
    skipDuplicates: true,
  });
  if (count > 0) return true;
  await db.walletRegistration.updateMany({
    where: { cardId, deviceLibraryId },
    data: { pushToken },
  });
  return false;
}

export async function unregisterAppleDevice(
  cardId: string,
  deviceLibraryId: string,
): Promise<void> {
  await db.walletRegistration.deleteMany({ where: { cardId, deviceLibraryId } });
}

/** The serials of this iPhone's passes changed after `since` (all when null). */
export async function findUpdatedAppleSerials(
  deviceLibraryId: string,
  since: Date | null,
): Promise<UpdatedSerial[]> {
  const rows = await db.walletRegistration.findMany({
    where: { deviceLibraryId, ...(since ? { card: { updatedAt: { gt: since } } } : {}) },
    select: { card: { select: { appleSerial: true, updatedAt: true } } },
  });
  return rows.map(({ card }) => ({
    serial: card.appleSerial,
    updatedAt: card.updatedAt,
  }));
}

export async function findApplePushTokens(cardId: string): Promise<string[]> {
  const rows = await db.walletRegistration.findMany({
    where: { cardId },
    select: { pushToken: true },
    distinct: ["pushToken"],
  });
  return rows.map((row) => row.pushToken);
}

/** Moves `updatedAt` (and the version) so Wallet sees the card as changed. */
export async function touchCard(cardId: string): Promise<void> {
  await db.businessCard.updateMany({
    where: { id: cardId },
    // Set here: Wallet compares it with its tag, so it must move every time.
    data: { version: { increment: 1 }, updatedAt: new Date() },
  });
}

/**
 * Drops registrations whose push token Apple no longer accepts. A dead token
 * is dead for every pass of our pass type, so it goes for all cards.
 */
export async function forgetApplePushTokens(
  pushTokens: readonly string[],
): Promise<void> {
  await db.walletRegistration.deleteMany({
    where: { pushToken: { in: [...pushTokens] } },
  });
}
