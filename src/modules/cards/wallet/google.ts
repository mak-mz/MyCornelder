import { z } from "zod";
import type { Locale } from "@/i18n/request";
import { fieldsFor } from "../privacy";
import type { ResolvedField } from "../resolve";
import type { CardWallet } from "../schemas";
import type { PublicCard } from "../view";

/**
 * Google Wallet generic passes for business cards. Pure: building the class,
 * the object and the save-link claims. `google-client.ts` talks to the API.
 *
 * One class serves every card (the class holds no styling for generic passes);
 * each card has its own object, whose colour, title and fields come from the
 * card's template. The object id is derived from the card id, so it never
 * needs to be looked up.
 */

export const GOOGLE_WALLET_SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";
export const GOOGLE_SAVE_URL = "https://pay.google.com/gp/v/save/";

const CLASS_SUFFIX = "cdm_business_card";
const OBJECT_PREFIX = "card_";
const ISSUER_ID = /^\d{1,30}$/;
/** Google allows letters, digits, ".", "_" and "-" after the issuer id. */
const ID_SUFFIX = /^[A-Za-z0-9._-]{1,100}$/;
const OTHER_LOCALE: Readonly<Record<Locale, Locale>> = { pt: "en", en: "pt" };

const serviceAccountSchema = z.object({
  client_email: z.string().email(),
  private_key: z.string().includes("PRIVATE KEY"),
});

export interface ServiceAccount {
  clientEmail: string;
  privateKey: string;
}

/** The service account from its base64-encoded JSON key file, or null. */
export function parseServiceAccount(base64: string): ServiceAccount | null {
  try {
    const json: unknown = JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
    const parsed = serviceAccountSchema.safeParse(json);
    return parsed.success
      ? { clientEmail: parsed.data.client_email, privateKey: parsed.data.private_key }
      : null;
  } catch {
    return null;
  }
}

export interface GoogleWalletIds {
  classId: string;
  objectId: string;
}

export function googleWalletIds(issuerId: string, cardId: string): GoogleWalletIds {
  if (!ISSUER_ID.test(issuerId)) throw new Error("Not a Google Wallet issuer id.");
  if (!ID_SUFFIX.test(cardId))
    throw new Error("Card id not usable in a Google Wallet id.");
  return {
    classId: `${issuerId}.${CLASS_SUFFIX}`,
    objectId: `${issuerId}.${OBJECT_PREFIX}${cardId}`,
  };
}

interface TranslatedString {
  language: Locale;
  value: string;
}

export interface LocalizedString {
  defaultValue: TranslatedString;
  translatedValues?: TranslatedString[];
}

export interface GenericClass {
  id: string;
}

export interface GenericObject {
  id: string;
  classId: string;
  state: "ACTIVE";
  cardTitle: LocalizedString;
  header: LocalizedString;
  subheader?: LocalizedString;
  hexBackgroundColor: string;
  logo?: { sourceUri: { uri: string }; contentDescription: LocalizedString };
  barcode: { type: "QR_CODE"; value: string };
  textModulesData: { id: string; header: string; body: string }[];
  linksModuleData: { uris: { id: string; uri: string; description: string }[] };
}

export function buildGenericClass(classId: string): GenericClass {
  return { id: classId };
}

/** A PT/EN pair, with the holder's language first. */
function localized(
  text: Readonly<Record<Locale, string>>,
  locale: Locale,
): LocalizedString {
  const other = OTHER_LOCALE[locale];
  return {
    defaultValue: { language: locale, value: text[locale] },
    translatedValues: [{ language: other, value: text[other] }],
  };
}

function single(locale: Locale, value: string): LocalizedString {
  return { defaultValue: { language: locale, value } };
}

function bySource(
  fields: readonly ResolvedField[],
  source: string,
): ResolvedField | undefined {
  return fields.find((field) => field.source === source);
}

/** Labels of the card's own link on the pass. */
const LINK_LABEL: Readonly<Record<Locale, string>> = {
  pt: "Cartão digital",
  en: "Digital card",
};

export interface GenericObjectInput {
  ids: GoogleWalletIds;
  card: PublicCard;
  /** The holder's language: field labels are already resolved in it. */
  locale: Locale;
  /** The card's public address, printed as the QR code. */
  cardUrl: string;
  /** Google fetches the logo itself, so only an HTTPS address is used. */
  logoUrl: string;
}

/** The card as an active generic pass: name, job title, the Google fields and the QR code. */
export function buildGenericObject(input: GenericObjectInput): GenericObject {
  const { ids, card, locale, cardUrl, logoUrl } = input;
  const { cardTitle, backgroundColor } = card.wallet.google;
  const name =
    bySource(card.fields, "profile.displayName")?.value ??
    `${card.names.firstName} ${card.names.lastName}`;
  const google = fieldsFor(card.fields, "google");
  const jobTitle = bySource(google, "profile.jobTitle");
  const modules = google.filter(
    (field) => field.source !== "profile.displayName" && field !== jobTitle,
  );

  return {
    id: ids.objectId,
    classId: ids.classId,
    state: "ACTIVE",
    cardTitle: localized(cardTitle, locale),
    header: single(locale, name),
    ...(jobTitle ? { subheader: single(locale, jobTitle.value) } : {}),
    hexBackgroundColor: backgroundColor,
    ...(logoUrl.startsWith("https://")
      ? {
          logo: {
            sourceUri: { uri: logoUrl },
            contentDescription: single(locale, cardTitle[locale]),
          },
        }
      : {}),
    barcode: { type: "QR_CODE", value: cardUrl },
    textModulesData: modules.map((field) => ({
      id: field.key,
      header: field.label,
      body: field.value,
    })),
    linksModuleData: {
      uris: [{ id: "card", uri: cardUrl, description: LINK_LABEL[locale] }],
    },
  };
}

export interface ExpiredObject {
  id: string;
  classId: string;
  state: "EXPIRED";
  cardTitle: LocalizedString;
  header: LocalizedString;
  hexBackgroundColor: string;
  textModulesData: [];
}

export interface ExpiredObjectInput {
  ids: GoogleWalletIds;
  wallet: CardWallet;
  locale: Locale;
}

/**
 * What a hidden card's pass becomes: Google moves it to "Expired passes", and
 * it keeps only the template's title and colour, so the holder's name and
 * contacts do not stay on the phone after the card is withdrawn.
 */
export function buildExpiredObject({
  ids,
  wallet,
  locale,
}: ExpiredObjectInput): ExpiredObject {
  const { cardTitle, backgroundColor } = wallet.google;
  const title = localized(cardTitle, locale);
  return {
    id: ids.objectId,
    classId: ids.classId,
    state: "EXPIRED",
    cardTitle: title,
    header: title,
    hexBackgroundColor: backgroundColor,
    textModulesData: [],
  };
}

export interface SaveJwtInput {
  clientEmail: string;
  objectId: string;
  /** Sites allowed to show the save button; the link itself works from anywhere. */
  origins: readonly string[];
  now: Date;
}

/** Claims of the "Add to Google Wallet" token for an object already created by the API. */
export function saveJwtClaims(input: SaveJwtInput) {
  return {
    iss: input.clientEmail,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(input.now.getTime() / 1000),
    origins: [...input.origins],
    payload: { genericObjects: [{ id: input.objectId }] },
  };
}

export function saveUrl(signedJwt: string): string {
  return `${GOOGLE_SAVE_URL}${signedJwt}`;
}
