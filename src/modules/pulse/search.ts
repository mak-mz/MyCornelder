import "server-only";
import { db } from "@/lib/db";
import { type Principal, can } from "@/modules/authorization/policy";
import { visibleGroupWhere, visiblePostWhere } from "./access";
import { displayNames } from "./guards";
import { excerpt, plainText } from "./mentions";

/** Pulse sources for the intranet's global search, with the same visibility rules. */

export interface PulseSearchHit {
  kind: "post" | "community";
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
  date: Date | null;
}

const PER_SOURCE = 6;
const TITLE_LENGTH = 90;

export async function searchPulse(
  principal: Principal,
  q: string,
): Promise<PulseSearchHit[]> {
  if (!can(principal, "pulse:view")) return [];
  const contains = { contains: q, mode: "insensitive" as const };
  const [posts, groups] = await Promise.all([
    db.pulsePost.findMany({
      where: { AND: [visiblePostWhere(principal), { body: contains }] },
      select: {
        id: true,
        body: true,
        createdAt: true,
        author: { select: { profile: { select: { displayName: true } } } },
        group: { select: { name: true } },
        mentions: { select: { userId: true } },
      },
      orderBy: { createdAt: "desc" },
      take: PER_SOURCE,
    }),
    db.pulseGroup.findMany({
      where: {
        AND: [
          visibleGroupWhere(principal),
          { OR: [{ name: contains }, { description: contains }] },
        ],
      },
      select: { id: true, name: true, description: true },
      orderBy: { name: "asc" },
      take: PER_SOURCE,
    }),
  ]);
  const names = await displayNames(
    posts.flatMap((post) => post.mentions.map((m) => m.userId)),
  );
  return [
    ...posts.map<PulseSearchHit>((post) => ({
      kind: "post",
      id: post.id,
      title: excerpt(plainText(post.body, names), TITLE_LENGTH),
      subtitle: [post.author.profile?.displayName, post.group?.name]
        .filter(Boolean)
        .join(" · "),
      href: `/pulse/posts/${post.id}`,
      date: post.createdAt,
    })),
    ...groups.map<PulseSearchHit>((group) => ({
      kind: "community",
      id: group.id,
      title: group.name,
      subtitle: group.description || null,
      href: `/pulse/communities?q=${encodeURIComponent(group.name)}`,
      date: null,
    })),
  ];
}
