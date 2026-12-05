import type { NotificationType } from "@/generated/prisma/enums";

/**
 * Asking holders to publish their card (Phase 10): an in-app notification
 * that opens My card, where the holder reviews the card and gives consent.
 * Kept free of I/O so it is tested on its own; `consent-notify.ts` sends it.
 */

/** Where the request takes the holder; also how a sent request is recognised. */
export const CONSENT_REQUEST_HREF = "/profile/card";

/**
 * A system notification: always delivered, as it needs an answer. The text
 * is stored in Portuguese, the intranet's primary language, like the others.
 */
export const CONSENT_REQUEST_TYPE: NotificationType = "SYSTEM";

/** A holder asked within this many days is not asked again. */
const ASK_AGAIN_AFTER_DAYS = 7;

export function askedRecentlySince(now: Date): Date {
  const since = new Date(now);
  since.setUTCDate(since.getUTCDate() - ASK_AGAIN_AFTER_DAYS);
  return since;
}

/** The waiting holders to ask now: each once, none asked lately. */
export function whoToAsk(
  waiting: readonly string[],
  askedRecently: ReadonlySet<string>,
): string[] {
  return [...new Set(waiting)].filter((userId) => !askedRecently.has(userId));
}

export interface ConsentRequest {
  type: NotificationType;
  title: string;
  body: string;
  href: string;
}

export function consentRequest(
  t: (key: "consentTitle" | "consentBody") => string,
): ConsentRequest {
  return {
    type: CONSENT_REQUEST_TYPE,
    title: t("consentTitle"),
    body: t("consentBody"),
    href: CONSENT_REQUEST_HREF,
  };
}
