import type { CardStatus } from "@/generated/prisma/enums";
import { HEX_COLOUR } from "./colour";
import type { FieldDef } from "./schemas";

/**
 * Rules for the employee's own card ("My card"). Pure, so the browser can use
 * them for the live preview and the server actions apply the same rules.
 */

/** Template fields the holder may fill in: custom values marked `employee`. */
export function editableFields(fields: readonly FieldDef[]): readonly FieldDef[] {
  return fields.filter((field) => field.source === "custom" && field.edit === "employee");
}

export interface ConsentState {
  status: CardStatus;
  publishConsentAt: Date | null;
}

/** What to write: withdrawal writes only the consent, never the status. */
export type ConsentWrite =
  { status: "ACTIVE"; publishConsentAt: Date } | { publishConsentAt: null };

export type ConsentResult =
  | { ok: true; value: ConsentWrite }
  | { ok: true; unchanged: true }
  | { ok: false; error: "missing_required" | "not_publishable" };

const UNCHANGED: ConsentResult = { ok: true, unchanged: true };

/**
 * Publishing records the holder's consent and makes a draft card active.
 * Withdrawing clears the consent and leaves the status alone: the card is
 * hidden by the missing consent, and a suspension an administrator set stays
 * in place when the holder publishes again. Suspended and revoked cards are
 * for administrators to bring back. Asking for the state the card is already
 * in changes nothing, so a repeated publish keeps the original consent date.
 */
export function consentChange(
  current: ConsentState,
  consent: boolean,
  now: Date,
  missingRequired: readonly string[],
): ConsentResult {
  const published = current.publishConsentAt !== null;
  if (!consent) {
    return published ? { ok: true, value: { publishConsentAt: null } } : UNCHANGED;
  }
  if (isLockedByAdmin(current.status)) return { ok: false, error: "not_publishable" };
  if (published && current.status === "ACTIVE") return UNCHANGED;
  if (missingRequired.length > 0) return { ok: false, error: "missing_required" };
  return { ok: true, value: { status: "ACTIVE", publishConsentAt: now } };
}

/** Holders cannot publish these: an administrator suspended or revoked them. */
export function isLockedByAdmin(status: CardStatus): boolean {
  return status === "SUSPENDED" || status === "REVOKED";
}

export interface SignatureInput {
  name: string;
  title?: string;
  department?: string;
  organisation: string;
  cardUrl: string;
  linkLabel: string;
  /** Brand colour for the name and link. */
  colour: string;
}

export interface EmailSignature {
  html: string;
  text: string;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
}

/** A signature to paste into Outlook or Gmail, with a link to the card. */
export function emailSignature(input: SignatureInput): EmailSignature {
  if (!/^https?:\/\/[^\s"<>]+$/.test(input.cardUrl)) {
    throw new Error("Signature link must be an http(s) URL.");
  }
  if (!HEX_COLOUR.test(input.colour)) throw new Error("Signature colour must be hex.");

  const details = [input.title, input.department, input.organisation].filter(
    (line): line is string => Boolean(line),
  );
  const link = `${input.linkLabel}: ${input.cardUrl}`;
  const html = [
    `<p style="margin:0;font-family:Arial,sans-serif;font-size:13px;line-height:1.4;color:#1F140F">`,
    `<strong style="font-size:15px;color:${input.colour}">${escapeHtml(input.name)}</strong><br>`,
    ...details.map((line) => `${escapeHtml(line)}<br>`),
    `<a href="${escapeHtml(input.cardUrl)}" style="color:${input.colour}">`,
    `${escapeHtml(input.linkLabel)}</a>`,
    `</p>`,
  ].join("");
  return { html, text: [input.name, ...details, link].join("\n") };
}
