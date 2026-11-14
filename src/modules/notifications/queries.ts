import "server-only";
import { db } from "@/lib/db";
import { type PageRequest, type Paginated, buildPageMeta } from "@/lib/pagination";

const select = {
  id: true,
  type: true,
  title: true,
  body: true,
  href: true,
  readAt: true,
  createdAt: true,
} as const;

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
};

export function countUnread(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null } });
}

export function listRecent(userId: string, take = 8): Promise<NotificationRow[]> {
  return db.notification.findMany({
    where: { userId },
    select,
    orderBy: { createdAt: "desc" },
    take,
  });
}

export async function listNotifications(
  userId: string,
  page: PageRequest,
): Promise<Paginated<NotificationRow>> {
  const where = { userId };
  const [items, total] = await Promise.all([
    db.notification.findMany({
      where,
      select,
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    db.notification.count({ where }),
  ]);
  return { items, meta: buildPageMeta(page, total) };
}
