import "server-only";
import { getTranslations } from "next-intl/server";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { Principal } from "@/modules/authorization/policy";
import { notifyUsers } from "@/modules/notifications/service";
import { reverseActivityXp } from "@/modules/play/activity";
import { PulseError } from "./constants";
import { requirePulsePermission } from "./guards";
import { type ModerationTarget, reportWhereFor } from "./moderation-rules";
import { postHref } from "./notify";

/**
 * Moderation from the administration queue (pulse:moderate). Hidden content
 * is kept, not deleted, so the decision can be reviewed and undone; every
 * decision is in the audit log.
 */

interface TargetFacts {
  authorId: string;
  postId: string;
  hiddenAt: Date | null;
}

async function loadTarget(target: ModerationTarget): Promise<TargetFacts> {
  if (target.kind === "post") {
    const post = await db.pulsePost.findFirst({
      where: { id: target.id, deletedAt: null },
      select: { id: true, authorId: true, hiddenAt: true },
    });
    if (!post) throw new PulseError("not_found");
    return { authorId: post.authorId, postId: post.id, hiddenAt: post.hiddenAt };
  }
  const comment = await db.pulseComment.findFirst({
    where: { id: target.id, deletedAt: null },
    select: { authorId: true, postId: true, hiddenAt: true },
  });
  if (!comment) throw new PulseError("not_found");
  return comment;
}

async function setHidden(
  target: ModerationTarget,
  principal: Principal,
  hidden: boolean,
) {
  const hiddenAt = hidden ? new Date() : null;
  if (target.kind === "post") {
    await db.pulsePost.update({
      where: { id: target.id },
      data: { hiddenAt, hiddenById: hidden ? principal.userId : null },
    });
  } else {
    await db.pulseComment.update({ where: { id: target.id }, data: { hiddenAt } });
  }
}

async function closeReports(
  target: ModerationTarget,
  principal: Principal,
  status: "RESOLVED" | "DISMISSED",
  resolution: string,
): Promise<number> {
  const result = await db.pulseReport.updateMany({
    where: { ...reportWhereFor(target), status: "OPEN" },
    data: {
      status,
      resolution,
      resolvedById: principal.userId,
      resolvedAt: new Date(),
    },
  });
  return result.count;
}

function entityType(target: ModerationTarget): string {
  return target.kind === "post" ? "PulsePost" : "PulseComment";
}

/** Hides a post or comment, closes its open reports and tells the author. */
export async function hideContent(
  principal: Principal,
  target: ModerationTarget,
): Promise<void> {
  requirePulsePermission(principal, "pulse:moderate");
  const facts = await loadTarget(target);
  if (!facts.hiddenAt) await setHidden(target, principal, true);
  const closed = await closeReports(target, principal, "RESOLVED", "hidden");
  await writeAudit({
    actorId: principal.userId,
    action: `pulse.${target.kind}.hide`,
    entityType: entityType(target),
    entityId: target.id,
    metadata: { reportsClosed: closed, targetUserId: facts.authorId },
  });
  if (facts.hiddenAt) return;
  if (target.kind === "post") {
    await reverseActivityXp(
      "pulse.post",
      target.id,
      "Publicação ocultada pela moderação do CdM Pulse",
    );
  }
  const t = await getTranslations({ locale: "pt", namespace: "pulse.notify" });
  await notifyUsers(
    [facts.authorId],
    {
      type: "SYSTEM",
      title: t(target.kind === "post" ? "hiddenPost" : "hiddenComment"),
      body: t("hiddenBody"),
      href: target.kind === "comment" ? postHref(facts.postId) : undefined,
    },
    principal.userId,
  );
}

/** Undoes a hide (points taken back are not paid again). */
export async function restoreContent(
  principal: Principal,
  target: ModerationTarget,
): Promise<void> {
  requirePulsePermission(principal, "pulse:moderate");
  const facts = await loadTarget(target);
  if (!facts.hiddenAt) return;
  await setHidden(target, principal, false);
  await writeAudit({
    actorId: principal.userId,
    action: `pulse.${target.kind}.restore`,
    entityType: entityType(target),
    entityId: target.id,
    metadata: { targetUserId: facts.authorId },
  });
}

/** The reports were unfounded: close them and leave the content as it is. */
export async function dismissReports(
  principal: Principal,
  target: ModerationTarget,
): Promise<void> {
  requirePulsePermission(principal, "pulse:moderate");
  await loadTarget(target);
  const closed = await closeReports(target, principal, "DISMISSED", "no_action");
  await writeAudit({
    actorId: principal.userId,
    action: "pulse.report.dismiss",
    entityType: entityType(target),
    entityId: target.id,
    metadata: { reportsClosed: closed },
  });
}
