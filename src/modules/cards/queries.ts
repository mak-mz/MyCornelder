import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { Locale } from "@/i18n/request";
import { type CardQr, qrSchema } from "./schemas";
import { isCardSlug } from "./slug";
import { type CardRecord, type PublicCard, toPublicCard } from "./view";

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
