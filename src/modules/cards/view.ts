import { z } from "zod";
import type { CardStatus } from "@/generated/prisma/enums";
import type { Locale } from "@/i18n/request";
import { type CardPrivacy, isPubliclyVisible, publicFields } from "./privacy";
import { type ResolvedField, resolveCard } from "./resolve";
import {
  type CardBrand,
  type CardQr,
  type CardWallet,
  type Overrides,
  brandSchema,
  fieldsSchema,
  qrSchema,
  walletSchema,
} from "./schemas";

/**
 * Turns a card as loaded from the database into what the public page, the
 * vCard and the photo route may show. Pure: `queries.ts` does the loading.
 * Everything stored as JSON is parsed again here, so a template saved by an
 * older version, or edited by hand, cannot reach a public surface unchecked.
 */

/** The shape `queries.ts` selects. */
export interface CardRecord {
  id: string;
  slug: string;
  status: CardStatus;
  publishConsentAt: Date | null;
  userId: string | null;
  updatedAt: Date;
  overrides: unknown;
  template: { brand: unknown; fields: unknown; qr: unknown; wallet: unknown };
  user: {
    email: string;
    status: string;
    deletedAt: Date | null;
    profile: {
      displayName: string;
      firstName: string;
      lastName: string;
      jobTitle: string | null;
      mobilePhone: string | null;
      phoneExt: string | null;
      showMobilePhone: boolean;
      photoKey: string | null;
      department: { name: string } | null;
      location: { name: string } | null;
    } | null;
  } | null;
}

export interface PublicCard {
  id: string;
  slug: string;
  ownerId: string;
  names: { firstName: string; lastName: string };
  /** Resolved fields with the holder's privacy choices already applied. */
  fields: readonly ResolvedField[];
  privacy: CardPrivacy;
  brand: CardBrand;
  qr: CardQr;
  wallet: CardWallet;
  photoKey: string | null;
  /** Last change of the card, written as vCard REV. */
  revision: Date;
}

const overridesSchema = z.record(z.string(), z.string());

function parseOverrides(value: unknown): Overrides {
  const parsed = overridesSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

export interface ResolvedRecord {
  card: PublicCard;
  /** Required fields left empty: the card cannot be published until they are filled. */
  missingRequired: readonly string[];
  /** Fields whose value was dropped because it no longer fits the field's type. */
  invalid: readonly string[];
}

function parseTemplate(template: CardRecord["template"]) {
  const fields = fieldsSchema.safeParse(template.fields);
  const brand = brandSchema.safeParse(template.brand);
  const qr = qrSchema.safeParse(template.qr);
  const wallet = walletSchema.safeParse(template.wallet);
  if (!fields.success || !brand.success || !qr.success || !wallet.success) return null;
  return { fields: fields.data, brand: brand.data, qr: qr.data, wallet: wallet.data };
}

/**
 * The card as it would look, whatever its status: the holder's own preview.
 * Null when there is no holder or the stored template no longer parses.
 */
export function resolveRecord(record: CardRecord, locale: Locale): ResolvedRecord | null {
  const { user } = record;
  const profile = user?.profile;
  if (!user || !profile || !record.userId) return null;
  const template = parseTemplate(record.template);
  if (!template) return null;

  const resolved = resolveCard({
    source: {
      profile,
      user: { email: user.email },
      department: profile.department,
      location: profile.location,
    },
    fields: template.fields,
    overrides: parseOverrides(record.overrides),
    locale,
  });
  const privacy: CardPrivacy = { showMobilePhone: profile.showMobilePhone };
  return {
    card: {
      id: record.id,
      slug: record.slug,
      ownerId: record.userId,
      names: { firstName: profile.firstName, lastName: profile.lastName },
      fields: publicFields(resolved.fields, privacy),
      privacy,
      brand: template.brand,
      qr: template.qr,
      wallet: template.wallet,
      photoKey: profile.photoKey,
      revision: record.updatedAt,
    },
    missingRequired: resolved.missingRequired,
    invalid: resolved.invalid,
  };
}

/** The card at `/c/{slug}` as the public may see it, or null if it is hidden. */
export function toPublicCard(record: CardRecord, locale: Locale): PublicCard | null {
  const { user } = record;
  const visible = isPubliclyVisible({
    status: record.status,
    publishConsentAt: record.publishConsentAt,
    userId: record.userId,
    holderActive: user?.status === "ACTIVE" && user.deletedAt === null,
  });
  if (!visible) return null;
  const resolved = resolveRecord(record, locale);
  return resolved && resolved.missingRequired.length === 0 ? resolved.card : null;
}
