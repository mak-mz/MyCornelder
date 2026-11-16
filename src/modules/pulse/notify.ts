import "server-only";
import { getTranslations } from "next-intl/server";
import { db } from "@/lib/db";
import { notifyUsers } from "@/modules/notifications/service";
import { displayNames } from "./guards";
import { excerpt, plainText } from "./mentions";

/**
 * CdM Pulse notifications through the shared in-app system. Text is stored
 * in Portuguese, the intranet's primary language, like other notifications.
 * Each type can be switched off in the notification preferences; reactions
 * are opt-in (off unless the employee turns them on), to avoid noise.
 */
async function texts() {
  return getTranslations({ locale: "pt", namespace: "pulse.notify" });
}

export const postHref = (postId: string) => `/pulse/posts/${encodeURIComponent(postId)}`;

async function actorName(actorId: string): Promise<string> {
  return (await displayNames([actorId])).get(actorId) ?? "";
}

async function bodyExcerpt(body: string): Promise<string> {
  const names = await displayNames(
    [...body.matchAll(/\]\(([a-z0-9]{10,40})\)/g)].map((match) => match[1]),
  );
  return excerpt(plainText(body, names));
}

export async function notifyMentions(
  userIds: readonly string[],
  source: { postId: string; body: string; inComment: boolean },
  actorId: string,
): Promise<void> {
  if (userIds.length === 0) return;
  const [t, name, text] = await Promise.all([
    texts(),
    actorName(actorId),
    bodyExcerpt(source.body),
  ]);
  await notifyUsers(
    userIds,
    {
      type: "PULSE_MENTION",
      title: t(source.inComment ? "mentionComment" : "mentionPost", { name }),
      body: text,
      href: postHref(source.postId),
    },
    actorId,
  );
}

export async function notifyComment(
  post: { id: string; authorId: string },
  comment: { body: string; parentAuthorId: string | null },
  actorId: string,
  alreadyNotified: readonly string[],
): Promise<void> {
  const [t, name, text] = await Promise.all([
    texts(),
    actorName(actorId),
    bodyExcerpt(comment.body),
  ]);
  const skip = new Set(alreadyNotified);
  const href = postHref(post.id);
  if (comment.parentAuthorId && !skip.has(comment.parentAuthorId)) {
    await notifyUsers(
      [comment.parentAuthorId],
      { type: "PULSE_REPLY", title: t("reply", { name }), body: text, href },
      actorId,
    );
    skip.add(comment.parentAuthorId);
  }
  if (!skip.has(post.authorId)) {
    await notifyUsers(
      [post.authorId],
      { type: "PULSE_COMMENT", title: t("comment", { name }), body: text, href },
      actorId,
    );
  }
}

/** Only for employees who switched reaction notifications on. */
export async function notifyReaction(
  post: { id: string; authorId: string; body: string },
  actorId: string,
): Promise<void> {
  if (post.authorId === actorId) return;
  const optedIn = await db.notificationPreference.findUnique({
    where: { userId_type: { userId: post.authorId, type: "PULSE_REACTION" } },
    select: { inApp: true },
  });
  if (!optedIn?.inApp) return;
  const [t, name, text] = await Promise.all([
    texts(),
    actorName(actorId),
    bodyExcerpt(post.body),
  ]);
  await notifyUsers(
    [post.authorId],
    {
      type: "PULSE_REACTION",
      title: t("reaction", { name }),
      body: text,
      href: postHref(post.id),
    },
    actorId,
  );
}

/** Announcements reach everyone who can see them: the company or the group. */
export async function notifyAnnouncement(
  post: { id: string; body: string; groupId: string | null },
  actorId: string,
): Promise<void> {
  const [t, name, text] = await Promise.all([
    texts(),
    actorName(actorId),
    bodyExcerpt(post.body),
  ]);
  const recipients = post.groupId
    ? (
        await db.pulseGroupMember.findMany({
          where: { groupId: post.groupId, status: "ACTIVE" },
          select: { userId: true },
        })
      ).map((row) => row.userId)
    : (
        await db.user.findMany({
          where: {
            status: "ACTIVE",
            deletedAt: null,
            roles: {
              some: {
                role: { permissions: { some: { permission: { key: "pulse:view" } } } },
              },
            },
          },
          select: { id: true },
        })
      ).map((row) => row.id);
  await notifyUsers(
    recipients,
    {
      type: "ANNOUNCEMENT",
      title: t("announcement", { name }),
      body: text,
      href: postHref(post.id),
    },
    actorId,
  );
}
