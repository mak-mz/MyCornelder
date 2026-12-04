import type { Locale } from "@/i18n/request";
import { fieldsFor } from "../privacy";
import type { ResolvedField } from "../resolve";
import type { CardWallet } from "../schemas";
import type { PublicCard } from "../view";

/**
 * Apple Wallet `pass.json` for business cards (generic style). Pure: the
 * images, signing and zip are in `apple-images.ts` and `apple-sign.ts`.
 */

/** A generic pass with a square (QR) code shows at most four of these. */
const MAX_FRONT_FIELDS = 4;
const MAX_SECONDARY_FIELDS = 2;
const NAME_SOURCE = "profile.displayName";

const LINK_LABEL: Readonly<Record<Locale, string>> = {
  pt: "Cartão digital",
  en: "Digital card",
};

export interface ApplePassConfig {
  passTypeId: string;
  teamId: string;
}

/** Where the phone asks for updates, and the token it sends back. */
export interface PassWebService {
  url: string;
  token: string;
}

export interface PassField {
  key: string;
  label?: string;
  value: string;
}

export interface PassJson {
  formatVersion: 1;
  passTypeIdentifier: string;
  teamIdentifier: string;
  serialNumber: string;
  organizationName: string;
  description: string;
  backgroundColor: string;
  foregroundColor: string;
  labelColor: string;
  webServiceURL?: string;
  authenticationToken?: string;
  voided?: true;
  barcodes?: {
    format: "PKBarcodeFormatQR";
    message: string;
    messageEncoding: "iso-8859-1";
  }[];
  generic: {
    primaryFields: PassField[];
    secondaryFields: PassField[];
    auxiliaryFields: PassField[];
    backFields: PassField[];
  };
}

export function hexToRgb(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`;
}

interface PassBaseInput {
  config: ApplePassConfig;
  /** `BusinessCard.appleSerial`: stays the same for the life of the card. */
  serial: string;
  locale: Locale;
  organisation: string;
  /** Null, or not HTTPS, leaves the pass without updates: Wallet only calls HTTPS. */
  webService: PassWebService | null;
}

function passBase(input: PassBaseInput, wallet: CardWallet) {
  const { config, serial, locale, organisation, webService } = input;
  const { apple, google } = wallet;
  return {
    formatVersion: 1 as const,
    passTypeIdentifier: config.passTypeId,
    teamIdentifier: config.teamId,
    serialNumber: serial,
    organizationName: organisation,
    description: google.cardTitle[locale],
    backgroundColor: hexToRgb(apple.backgroundColor),
    foregroundColor: hexToRgb(apple.foregroundColor),
    labelColor: hexToRgb(apple.labelColor),
    ...(webService?.url.startsWith("https://")
      ? { webServiceURL: webService.url, authenticationToken: webService.token }
      : {}),
  };
}

/** Field keys must be unique across the pass; "name" and "link" are taken. */
const passField = (field: ResolvedField): PassField => ({
  key: `f_${field.key}`,
  label: field.label,
  value: field.value,
});

export interface PassJsonInput extends PassBaseInput {
  card: PublicCard;
  /** The card's public address, printed as the QR code. */
  cardUrl: string;
}

/** The published card: name on the front, up to four front fields, the rest on the back. */
export function buildPassJson(input: PassJsonInput): PassJson {
  const { card, cardUrl, locale } = input;
  const nameField = card.fields.find((field) => field.source === NAME_SOURCE);
  const name = nameField?.value ?? `${card.names.firstName} ${card.names.lastName}`;
  const front = fieldsFor(card.fields, "appleFront")
    .filter((field) => field.source !== NAME_SOURCE)
    .slice(0, MAX_FRONT_FIELDS)
    .map(passField);
  const back = fieldsFor(card.fields, "appleBack").map(passField);

  return {
    ...passBase(input, card.wallet),
    barcodes: [
      { format: "PKBarcodeFormatQR", message: cardUrl, messageEncoding: "iso-8859-1" },
    ],
    generic: {
      primaryFields: [{ key: "name", label: nameField?.label, value: name }],
      secondaryFields: front.slice(0, MAX_SECONDARY_FIELDS),
      auxiliaryFields: front.slice(MAX_SECONDARY_FIELDS),
      backFields: [...back, { key: "link", label: LINK_LABEL[locale], value: cardUrl }],
    },
  };
}

export interface VoidedPassInput extends PassBaseInput {
  wallet: CardWallet;
}

/**
 * What a withdrawn card's pass becomes: voided, with only the template's
 * title and colours, so no name or contact stays on the phone.
 */
export function voidedPassJson(input: VoidedPassInput): PassJson {
  return {
    ...passBase(input, input.wallet),
    voided: true,
    generic: {
      primaryFields: [
        { key: "name", value: input.wallet.google.cardTitle[input.locale] },
      ],
      secondaryFields: [],
      auxiliaryFields: [],
      backFields: [],
    },
  };
}
