import "server-only";
import { getTranslations } from "next-intl/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { waitingHolderIds } from "./admin-queries";
import {
  CONSENT_REQUEST_HREF,
  CONSENT_REQUEST_TYPE,
  type ConsentRequest,
  askedRecentlySince,
  consentRequest,
  whoToAsk,
} from "./consent-requests";
import { cardsEnabled } from "./route-deps";

/**
 * Sends the consent requests of `consent-requests.ts`. They are written here
 * rather than through `notifyUsers`: a system notification cannot be switched
 * off, the admin asking is asked too if their own card waits, and a failed
 * write must reach the admin instead of reading as "nobody to ask".
 */

async function request(): Promise<ConsentRequest> {
  return consentRequest(await getTranslations({ locale: "pt", namespace: "cardNotify" }));
}

async function send(
  client: Prisma.TransactionClient | typeof db,
  userIds: readonly string[],
  payload: ConsentRequest,
): Promise<number> {
  if (userIds.length === 0) return 0;
  const result = await client.notification.createMany({
    data: userIds.map((userId) => ({ userId, ...payload })),
  });
  return result.count;
}

/**
 * Asks these holders, just issued a card, to review and publish it. Only while
 * cards are on: before that My card does not open, and "Ask for consent"
 * reaches them at the roll-out. Never throws, so the issue itself stands.
 */
export async function requestConsent(userIds: readonly string[]): Promise<number> {
  if (userIds.length === 0) return 0;
  try {
    if (!(await cardsEnabled())) return 0;
    return await send(db, [...new Set(userIds)], await request());
  } catch (error: unknown) {
    logger.error("cards.consent_request_failed", error, { count: userIds.length });
    return 0;
  }
}

export interface ConsentAskSummary {
  sent: number;
  /** Waiting, but asked in the last 7 days. */
  skipped: number;
}

/** Serialises "Ask for consent", so two clicks cannot both ask the same people. */
const ASK_LOCK = "cards.consent_request";

/**
 * Asks every holder whose card waits for consent, except those asked lately.
 * Throws when the requests could not be written.
 */
export async function askWaitingHolders(now = new Date()): Promise<ConsentAskSummary> {
  const [waiting, payload] = await Promise.all([waitingHolderIds(), request()]);
  if (waiting.length === 0) return { sent: 0, skipped: 0 };
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ASK_LOCK}))`;
    const recent = await tx.notification.findMany({
      where: {
        userId: { in: waiting },
        type: CONSENT_REQUEST_TYPE,
        href: CONSENT_REQUEST_HREF,
        createdAt: { gte: askedRecentlySince(now) },
      },
      select: { userId: true },
      distinct: ["userId"],
    });
    const ask = whoToAsk(waiting, new Set(recent.map((row) => row.userId)));
    const sent = await send(tx, ask, payload);
    return { sent, skipped: waiting.length - ask.length };
  });
}
