/** Emergency numbers shown in the sidebar and on the on-call page. */
export interface EmergencyContact {
  label: string;
  phone: string;
}

export const MAX_CONTACTS = 12;
const MAX_LABEL = 60;
const PHONE = /^\+?[\d\s()-]{3,24}$/;

export type ParsedContacts =
  | { ok: true; contacts: EmergencyContact[] }
  | { ok: false; line: number };

/** Reads one "name | number" pair per line; reports the first bad line. */
export function parseContacts(text: string): ParsedContacts {
  const lines = text
    .split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line.length > 0);

  const contacts: EmergencyContact[] = [];
  for (const [position, { line, number }] of lines.entries()) {
    if (position >= MAX_CONTACTS) return { ok: false, line: number };
    const separator = line.indexOf("|");
    const label = line.slice(0, separator).trim();
    const phone = line.slice(separator + 1).trim();
    if (separator < 1 || !label || label.length > MAX_LABEL || !PHONE.test(phone)) {
      return { ok: false, line: number };
    }
    contacts.push({ label, phone });
  }
  return { ok: true, contacts };
}

/** The editable text form of a contact list. */
export function contactsToText(contacts: readonly EmergencyContact[]): string {
  return contacts.map(({ label, phone }) => `${label} | ${phone}`).join("\n");
}

/** `tel:` link for a number as people write it ("+258 84 000 0000"). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/(?!^\+)[^\d]/g, "")}`;
}
