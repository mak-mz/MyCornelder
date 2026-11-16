import "server-only";
import { db } from "@/lib/db";
import { type Principal, can } from "@/modules/authorization/policy";
import { visiblePostWhere } from "./access";

/**
 * Storage rule for CdM Pulse media (the spec's "storage follows content"):
 * a photo or video attached to Pulse posts is served only to someone who may
 * see at least one of those posts, its author, or a moderator. Media not
 * attached to any post is left to the caller's normal rules.
 */
export async function canViewPulseMedia(
  principal: Principal,
  assetId: string,
): Promise<boolean> {
  const links = await db.pulsePostMedia.findMany({
    where: { assetId },
    select: { postId: true, post: { select: { authorId: true } } },
  });
  if (links.length === 0) return true;
  if (can(principal, "pulse:moderate")) return true;
  if (links.some((link) => link.post.authorId === principal.userId)) return true;
  const visible = await db.pulsePost.count({
    where: {
      id: { in: links.map((link) => link.postId) },
      ...visiblePostWhere(principal),
    },
  });
  return visible > 0;
}
