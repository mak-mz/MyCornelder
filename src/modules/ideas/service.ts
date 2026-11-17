import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { createRateLimiter } from "@/lib/rate-limit";
import { type Principal, can } from "@/modules/authorization/policy";
import { notifyUsers, userIdsWithPermission } from "@/modules/notifications/service";
import { tryAwardActivityXp } from "@/modules/play/activity";
import { IDEA_RATE_LIMIT, IdeaError, ideaReference } from "./access";
import type { IdeaInput, IdeaReviewInput } from "./schemas";
import { isUniqueViolation } from "@/lib/db-errors";
import { translateAfterSave } from "@/modules/translations/service";

const MAX_REFERENCE_ATTEMPTS = 5;
/** In-memory, like reactions: anonymous ideas have no author to count in the DB. */
const submissions = createRateLimiter(IDEA_RATE_LIMIT);

export const ideaHref = (ideaId: string) => `/pulse/ideas/${encodeURIComponent(ideaId)}`;

async function nextReference(year: number, offset: number): Promise<string> {
  const count = await db.pulseIdea.count({
    where: { reference: { startsWith: `ID-${year}-` } },
  });
  return ideaReference(year, count + 1 + offset);
}

/** Attachments must be the author's own fresh uploads (images or PDF). */
async function verifyAttachments(userId: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const unique = [...new Set(ids)];
  const count = await db.mediaAsset.count({
    where: {
      id: { in: unique },
      uploadedById: userId,
      kind: { in: ["image", "pdf"] },
      pulseIdeaFiles: { none: {} },
    },
  });
  if (count !== unique.length || unique.length !== ids.length) {
    throw new IdeaError("invalid_media");
  }
}

export async function submitIdea(
  principal: Principal,
  input: IdeaInput,
): Promise<{ id: string; reference: string }> {
  if (!can(principal, "ideas:submit")) throw new IdeaError("forbidden");
  if (!submissions.check(principal.userId).allowed) throw new IdeaError("rate_limited");
  const anonymous = input.isAnonymous;
  if (anonymous && input.attachmentIds.length > 0) throw new IdeaError("invalid_media");
  await verifyAttachments(principal.userId, input.attachmentIds);

  const year = new Date().getUTCFullYear();
  let idea: { id: string; reference: string } | null = null;
  for (let attempt = 0; attempt < MAX_REFERENCE_ATTEMPTS && !idea; attempt += 1) {
    try {
      idea = await db.pulseIdea.create({
        data: {
          reference: await nextReference(year, attempt),
          title: input.title,
          description: input.description,
          category: input.category,
          isAnonymous: anonymous,
          // Anonymous ideas never store the author.
          authorId: anonymous ? null : principal.userId,
          attachments: {
            create: input.attachmentIds.map((assetId) => ({ assetId })),
          },
        },
        select: { id: true, reference: true },
      });
    } catch (error: unknown) {
      if (!isUniqueViolation(error) || attempt === MAX_REFERENCE_ATTEMPTS - 1)
        throw error;
    }
  }
  if (!idea) throw new Error("Could not allocate an idea reference");

  // Nor may the audit trail identify an anonymous submitter.
  await writeAudit({
    actorId: anonymous ? null : principal.userId,
    action: "idea.submit",
    entityType: "PulseIdea",
    entityId: idea.id,
    metadata: { anonymous, category: input.category },
  });
  translateAfterSave("pulseIdea", idea.id);
  const reviewers = await userIdsWithPermission("ideas:review");
  await notifyUsers(
    reviewers,
    {
      type: "IDEA_STATUS",
      title: `Nova ideia ${idea.reference}: ${input.title}`.slice(0, 200),
      href: ideaHref(idea.id),
    },
    anonymous ? null : principal.userId,
  );
  if (!anonymous) {
    await tryAwardActivityXp({
      userId: principal.userId,
      rule: "pulse.idea",
      subjectId: idea.id,
      description: `Ideia submetida: ${idea.reference}`,
    });
  }
  return idea;
}

const STATUS_LABELS_PT: Record<IdeaReviewInput["status"], string> = {
  SUBMITTED: "Submetida",
  UNDER_REVIEW: "Em análise",
  APPROVED: "Aprovada",
  IN_PROGRESS: "Em implementação",
  COMPLETED: "Concluída",
  NOT_APPROVED: "Não aprovada",
};

/** A reviewer changes the status and (optionally) answers publicly. */
export async function reviewIdea(
  principal: Principal,
  input: IdeaReviewInput,
): Promise<void> {
  if (!can(principal, "ideas:review")) throw new IdeaError("forbidden");
  const existing = await db.pulseIdea.findUnique({
    where: { id: input.ideaId },
    select: {
      status: true,
      response: true,
      authorId: true,
      reference: true,
      title: true,
    },
  });
  if (!existing) throw new IdeaError("not_found");
  const statusChanged = existing.status !== input.status;
  if (!statusChanged && existing.response === input.response) return;

  await db.pulseIdea.update({
    where: { id: input.ideaId },
    data: {
      status: input.status,
      response: input.response,
      respondedById: principal.userId,
      ...(statusChanged ? { statusChangedAt: new Date() } : {}),
    },
  });
  await writeAudit({
    actorId: principal.userId,
    action: "idea.review",
    entityType: "PulseIdea",
    entityId: input.ideaId,
    metadata: { from: existing.status, to: input.status },
  });
  translateAfterSave("pulseIdea", input.ideaId);
  if (existing.authorId) {
    await notifyUsers(
      [existing.authorId],
      {
        type: "IDEA_STATUS",
        title: `${existing.reference}: ${STATUS_LABELS_PT[input.status]}`,
        body: existing.title,
        href: ideaHref(input.ideaId),
      },
      principal.userId,
    );
  }
}
