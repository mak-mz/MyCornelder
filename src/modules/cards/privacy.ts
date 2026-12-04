import type { CardStatus } from "@/generated/prisma/enums";
import type { ResolvedField } from "./resolve";
import type { FieldDef } from "./schemas";

/**
 * What a card shows to people who are not signed in (ADR-028). Stricter than the
 * directory (`src/modules/directory/privacy.ts`): the viewer is anonymous, so
 * `directory:view_private_fields` never applies and private fields stay hidden.
 */

/** The employee's own privacy choices, from `EmployeeProfile`. */
export interface CardPrivacy {
  showMobilePhone: boolean;
}

export type CardSurface = keyof FieldDef["show"];

/** Drops fields guarded by a privacy flag the employee has turned off. Returns a new list. */
export function publicFields(
  fields: readonly ResolvedField[],
  privacy: CardPrivacy,
): readonly ResolvedField[] {
  return fields.filter((field) => !field.privacy || privacy[field.privacy]);
}

/** Fields the template places on one surface: web page, vCard, a wallet pass side. */
export function fieldsFor(
  fields: readonly ResolvedField[],
  surface: CardSurface,
): readonly ResolvedField[] {
  return fields.filter((field) => field.show[surface]);
}

export interface CardVisibility {
  status: CardStatus;
  publishConsentAt: Date | null;
  /** Null once the holder's account is deleted. */
  userId: string | null;
  /** The holder's account is ACTIVE (not invited, suspended or deactivated). */
  holderActive: boolean;
}

/**
 * Whether anyone may open the card's public page, vCard and photo. Every other
 * case answers 404, so the public routes reveal nothing about inactive cards.
 * The `cards.enabled` switch is checked separately, by the route.
 */
export function isPubliclyVisible(card: CardVisibility): boolean {
  return (
    card.status === "ACTIVE" &&
    card.publishConsentAt !== null &&
    card.userId !== null &&
    card.holderActive
  );
}
