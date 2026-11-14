import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { FeedbackStatus, Priority } from "@/generated/prisma/enums";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";
import type { SubmitFeedbackInput } from "./schemas";
import { isAnonymousFeedbackAllowed } from "./settings";

const MAX_REFERENCE_ATTEMPTS = 5;

/** `FB-2026-00042`: readable, unique per year, carries no author information. */
async function nextReference(now: Date, offset: number): Promise<string> {
  const year = now.getUTCFullYear();
  const count = await db.feedback.count({
    where: { reference: { startsWith: `FB-${year}-` } },
  });
  return `FB-${year}-${String(count + 1 + offset).padStart(5, "0")}`;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

/**
 * Concurrent submissions can compute the same reference; the unique index
 * rejects the loser, which simply retries with the next number.
 */
async function createWithReference(
  data: Omit<Prisma.FeedbackUncheckedCreateInput, "reference">,
): Promise<{ id: string; reference: string }> {
  const now = new Date();
  for (let attempt = 0; attempt < MAX_REFERENCE_ATTEMPTS; attempt += 1) {
    try {
      return await db.feedback.create({
        data: { ...data, reference: await nextReference(now, attempt) },
        select: { id: true, reference: true },
      });
    } catch (error: unknown) {
      if (!isUniqueViolation(error) || attempt === MAX_REFERENCE_ATTEMPTS - 1)
        throw error;
    }
  }
  throw new Error("Could not allocate a feedback reference");
}

export async function submitFeedback(
  principal: Principal,
  input: SubmitFeedbackInput,
): Promise<{ id: string; reference: string }> {
  if (!can(principal, "feedback:submit")) throw new ForbiddenError("feedback:submit");
  const anonymous = input.isAnonymous && (await isAnonymousFeedbackAllowed());

  const feedback = await createWithReference({
    subject: input.subject,
    body: input.body,
    categoryId: input.categoryId,
    priority: input.priority,
    isAnonymous: anonymous,
    // Anonymous submissions never store the author.
    authorId: anonymous ? null : principal.userId,
  });
  const reference = feedback.reference;

  // Likewise, the audit trail must not identify an anonymous submitter.
  await writeAudit({
    actorId: anonymous ? null : principal.userId,
    action: "feedback.submit",
    entityType: "Feedback",
    entityId: feedback.id,
    metadata: { anonymous },
  });

  const reviewers = await userIdsWithPermission("feedback:review");
  await notifyUsers(reviewers, {
    type: "FEEDBACK_STATUS",
    title: `${reference} · ${input.subject}`,
    href: `/feedback/review/${feedback.id}`,
  });
  return feedback;
}

export async function updateFeedbackReview(
  principal: Principal,
  feedbackId: string,
  data: { status: FeedbackStatus; priority: Priority; assigneeId: string | null },
): Promise<void> {
  if (!can(principal, "feedback:review")) throw new ForbiddenError("feedback:review");
  const existing = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      status: true,
      authorId: true,
      isAnonymous: true,
      reference: true,
      subject: true,
    },
  });
  if (!existing) throw new Error("Feedback not found");

  const resolved = data.status === "RESOLVED" || data.status === "CLOSED";
  await db.feedback.update({
    where: { id: feedbackId },
    data: { ...data, resolvedAt: resolved ? new Date() : null },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "feedback.review",
    entityType: "Feedback",
    entityId: feedbackId,
    metadata: { from: existing.status, to: data.status, priority: data.priority },
  });

  if (existing.status !== data.status && !existing.isAnonymous && existing.authorId) {
    await notifyUsers(
      [existing.authorId],
      {
        type: "FEEDBACK_STATUS",
        title: `${existing.reference} · ${existing.subject}`,
        body: data.status,
        href: `/feedback/${feedbackId}`,
      },
      principal.userId,
    );
  }
}

export async function addFeedbackComment(
  principal: Principal,
  feedbackId: string,
  body: string,
  isInternal: boolean,
): Promise<void> {
  if (!can(principal, "feedback:review")) throw new ForbiddenError("feedback:review");
  const existing = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: { authorId: true, isAnonymous: true, reference: true, subject: true },
  });
  if (!existing) throw new Error("Feedback not found");

  await db.feedbackComment.create({
    data: { feedbackId, authorId: principal.userId, body, isInternal },
  });
  await writeAudit({
    actorId: principal.userId,
    action: isInternal ? "feedback.note" : "feedback.reply",
    entityType: "Feedback",
    entityId: feedbackId,
  });

  if (!isInternal && !existing.isAnonymous && existing.authorId) {
    await notifyUsers(
      [existing.authorId],
      {
        type: "FEEDBACK_STATUS",
        title: `${existing.reference} · ${existing.subject}`,
        href: `/feedback/${feedbackId}`,
      },
      principal.userId,
    );
  }
}
