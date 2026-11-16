import "server-only";
import { after } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { tryAwardActivityXp } from "@/modules/play/activity";

/**
 * Shows an approved recognition in the CdM Pulse feed as a recognition card
 * and pays the recipient's participation points. Safe to call twice: the
 * feed post is unique per recognition and the points per recognition id.
 * Team recognitions (no recipient) appear in the feed without points.
 */
export async function publishRecognitionToFeed(recognitionId: string): Promise<void> {
  const recognition = await db.recognitionPost.findFirst({
    where: { id: recognitionId, moderation: "APPROVED", deletedAt: null },
    select: { id: true, title: true, authorId: true, recipientId: true },
  });
  if (!recognition) return;
  try {
    await db.pulsePost.upsert({
      where: { recognitionId: recognition.id },
      update: {},
      create: {
        authorId: recognition.authorId,
        kind: "RECOGNITION",
        body: recognition.title,
        recognitionId: recognition.id,
      },
    });
  } catch (error: unknown) {
    logger.error("pulse.recognition_feed_failed", error, { recognitionId });
  }
  if (recognition.recipientId && recognition.recipientId !== recognition.authorId) {
    await tryAwardActivityXp({
      userId: recognition.recipientId,
      rule: "pulse.recognition_received",
      subjectId: recognition.id,
      description: "Reconhecimento recebido",
    });
  }
}

/**
 * Runs `publishRecognitionToFeed` after the response has been sent: the feed
 * card and the points are side effects, so publishing or approving a
 * recognition does not wait for them.
 */
export function scheduleRecognitionFeed(recognitionId: string): void {
  after(async () => {
    try {
      await publishRecognitionToFeed(recognitionId);
    } catch (error: unknown) {
      logger.error("pulse.recognition_feed_failed", error, { recognitionId });
    }
  });
}
