import { type CardPrivacy, fieldsFor, publicFields } from "./privacy";
import { type ResolvedField, cleanText } from "./resolve";
import { cardSlug } from "./slug";

/**
 * vCard export of a public card (RFC 2426 for 3.0, RFC 6350 for 4.0). The
 * privacy flags and the template's `show.vcard` placement are applied here, so
 * a caller cannot leak a private field by forgetting to filter. Every text
 * value is cleaned and escaped and every line folded, so no value can add a
 * property.
 *
 * Phones do not merge re-imported contacts by UID or refresh them from SOURCE:
 * a second import makes a duplicate or a guessed merge. UID, REV and SOURCE are
 * written for clients that do use them.
 */

export type VCardVersion = "4.0" | "3.0";

/** Outlook imports 3.0 reliably and 4.0 poorly; iOS and Android read both. */
export const DEFAULT_VCARD_VERSION: VCardVersion = "3.0";

export interface VCardInput {
  /** BusinessCard id, written as UID. */
  id: string;
  names: { firstName: string; lastName: string };
  /** The card's resolved fields, before privacy filtering. */
  fields: readonly ResolvedField[];
  privacy: CardPrivacy;
  organisation: string;
  /** Public https card URL (http only on localhost), written as SOURCE. */
  cardUrl: string;
  /** Last visible change of the card, written as REV. */
  revision?: Date;
  /** JPEG bytes, base64 (the stored WebP is converted by the route). */
  photo?: { jpegBase64: string };
}

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;
/** About 150 KB of JPEG; larger photos slow the public route and some phones refuse them. */
const MAX_PHOTO_BASE64_LENGTH = 200_000;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const CARD_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** https, or plain http on this machine while developing. */
const CARD_URL =
  /^(?:https:\/\/[^\s]+|http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?\/[^\s]*)$/;
const PRODID = "-//Cornelder de Mocambique//CdM Cards//PT";

/** Escapes a TEXT value: backslash, comma, semicolon and line breaks. */
export function escapeVCardText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds a content line at 75 octets (CRLF + space), never inside a UTF-8 character. */
export function foldVCardLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char, "utf8");
    // Continuation lines start with a space, which counts towards the limit.
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (octets + size > limit) {
      parts.push(current);
      current = "";
      octets = 0;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

interface Types {
  cell: string;
  workVoice: string;
  workEmail: string;
}

const TYPES: Readonly<Record<VCardVersion, Types>> = {
  "4.0": { cell: "cell", workVoice: "work,voice", workEmail: "work" },
  "3.0": { cell: "CELL", workVoice: "WORK,VOICE", workEmail: "INTERNET,WORK" },
};

function first(
  fields: readonly ResolvedField[],
  source: ResolvedField["source"],
): string | undefined {
  return fields.find((field) => field.source === source)?.value;
}

/** Sources written to FN, N, TITLE or ORG; other text goes into NOTE with its label. */
const NAMED_SOURCES: ReadonlySet<ResolvedField["source"]> = new Set([
  "profile.displayName",
  "profile.firstName",
  "profile.lastName",
  "profile.jobTitle",
  "department.name",
]);

function hasProperty(field: ResolvedField): boolean {
  return field.type !== "text" || NAMED_SOURCES.has(field.source);
}

function assertInput(input: VCardInput): void {
  if (!CARD_ID.test(input.id)) throw new Error("vCard id must be a plain card id.");
  if (!CARD_URL.test(input.cardUrl)) throw new Error("vCard card URL must be https.");
  const photo = input.photo?.jpegBase64;
  if (
    photo !== undefined &&
    (photo.length > MAX_PHOTO_BASE64_LENGTH ||
      photo.length % 4 !== 0 ||
      !BASE64.test(photo))
  ) {
    throw new Error("vCard photo must be base64 JPEG data of at most about 150 KB.");
  }
}

function contactLines(fields: readonly ResolvedField[], types: Types): string[] {
  const phones = fields
    .filter((field) => field.type === "phone")
    .map((field) => {
      const type = field.source === "profile.mobilePhone" ? types.cell : types.workVoice;
      return `TEL;TYPE=${type}:${escapeVCardText(field.value)}`;
    });
  const emails = fields
    .filter((field) => field.type === "email")
    .map((field) => `EMAIL;TYPE=${types.workEmail}:${escapeVCardText(field.value)}`);
  // URLs passed the https check in resolveCard: written as-is, since escaping commas would break them.
  const urls = fields
    .filter((field) => field.type === "url")
    .map((field) => `URL:${field.value}`);
  return [...phones, ...emails, ...urls];
}

function identityLines(input: VCardInput, fields: readonly ResolvedField[]): string[] {
  const firstName = cleanText(input.names.firstName);
  const lastName = cleanText(input.names.lastName);
  const fullName =
    first(fields, "profile.displayName") ?? `${firstName} ${lastName}`.trim();
  if (fullName === "") throw new Error("A vCard needs a name (FN).");

  const organisation = cleanText(input.organisation);
  const department = first(fields, "department.name");
  const title = first(fields, "profile.jobTitle");
  const org = [organisation, department].filter((part): part is string => Boolean(part));

  return [
    `FN:${escapeVCardText(fullName)}`,
    `N:${escapeVCardText(lastName)};${escapeVCardText(firstName)};;;`,
    ...(organisation ? [`ORG:${org.map(escapeVCardText).join(";")}`] : []),
    ...(title ? [`TITLE:${escapeVCardText(title)}`] : []),
  ];
}

function photoLines(photo: VCardInput["photo"], version: VCardVersion): string[] {
  if (!photo) return [];
  return version === "4.0"
    ? [`PHOTO:data:image/jpeg;base64,${photo.jpegBase64}`]
    : [`PHOTO;ENCODING=b;TYPE=JPEG:${photo.jpegBase64}`];
}

/** `20261204T190509Z`: the basic UTC timestamp form both versions accept. */
function revisionStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export function buildVCard(input: VCardInput, version: VCardVersion): string {
  assertInput(input);
  const fields = fieldsFor(publicFields(input.fields, input.privacy), "vcard");
  const notes = fields
    .filter((field) => !hasProperty(field))
    .map((field) => `${field.label}: ${field.value}`);

  const lines = [
    "BEGIN:VCARD",
    `VERSION:${version}`,
    ...(version === "4.0" ? ["KIND:individual"] : []),
    `PRODID:${PRODID}`,
    ...identityLines(input, fields),
    ...contactLines(fields, TYPES[version]),
    ...(notes.length > 0 ? [`NOTE:${escapeVCardText(notes.join("\n"))}`] : []),
    ...photoLines(input.photo, version),
    ...(input.revision ? [`REV:${revisionStamp(input.revision)}`] : []),
    `SOURCE:${input.cardUrl}`,
    `UID:urn:cornelder-card:${input.id}`,
    "END:VCARD",
  ];
  return lines.map(foldVCardLine).join(CRLF) + CRLF;
}

/** Download name for a card's vCard, ASCII only: `ana-machava.vcf`. */
export function vcardFileName(displayName: string): string {
  return `${cardSlug(displayName, new Set())}.vcf`;
}
