import "server-only";
import { db } from "@/lib/db";
import { profilePhotoUrl } from "@/lib/photos";
import type { Occasion } from "./rules";
import { localize } from "@/modules/translations/service";

export interface CongratulationView {
  id: string;
  occasion: Occasion;
  year: number;
  message: string;
  createdAt: Date;
  author: { userId: string; displayName: string; photoUrl: string | null };
}

const PROFILE_LIMIT = 50;

/** Congratulations received by a person, newest first (shown on their profile). */
export async function listCongratulationsFor(
  recipientId: string,
): Promise<CongratulationView[]> {
  const sourceRows = await db.congratulation.findMany({
    where: { recipientId, author: { deletedAt: null } },
    orderBy: { createdAt: "desc" },
    take: PROFILE_LIMIT,
    select: {
      id: true,
      occasion: true,
      year: true,
      message: true,
      createdAt: true,
      author: {
        select: {
          id: true,
          email: true,
          profile: { select: { displayName: true, photoKey: true } },
        },
      },
    },
  });
  const rows = await localize("congratulation", sourceRows);
  return rows.map((row) => ({
    id: row.id,
    occasion: row.occasion,
    year: row.year,
    message: row.message,
    createdAt: row.createdAt,
    author: {
      userId: row.author.id,
      displayName: row.author.profile?.displayName ?? row.author.email,
      photoUrl: profilePhotoUrl(row.author.id, row.author.profile?.photoKey ?? null),
    },
  }));
}

export interface CelebrationKey {
  userId: string;
  occasion: Occasion;
  year: number;
}

export interface CongratulationStats {
  count: number;
  /** The viewer's own message, when they already sent one. */
  mine: string | null;
}

export function statsKey(key: CelebrationKey): string {
  return `${key.userId}:${key.occasion}:${key.year}`;
}

/** How many congratulations each celebration has, and the viewer's own. */
export async function congratulationStats(
  keys: readonly CelebrationKey[],
  viewerId: string,
): Promise<Map<string, CongratulationStats>> {
  if (keys.length === 0) return new Map();
  const rows = await db.congratulation.findMany({
    where: {
      OR: keys.map((key) => ({
        recipientId: key.userId,
        occasion: key.occasion,
        year: key.year,
      })),
    },
    select: {
      recipientId: true,
      occasion: true,
      year: true,
      authorId: true,
      message: true,
    },
  });
  return rows.reduce((stats, row) => {
    const id = statsKey({
      userId: row.recipientId,
      occasion: row.occasion,
      year: row.year,
    });
    const current = stats.get(id) ?? { count: 0, mine: null };
    return new Map(stats).set(id, {
      count: current.count + 1,
      mine: row.authorId === viewerId ? row.message : current.mine,
    });
  }, new Map<string, CongratulationStats>());
}
