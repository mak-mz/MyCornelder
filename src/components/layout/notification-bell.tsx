import { countUnread } from "@/modules/notifications/queries";
import { NotificationBellLink } from "./notification-bell-link";

interface NotificationBellProps {
  userId: string;
}

/**
 * Server component: renders the bell with the current unread count; the
 * client part keeps it fresh by polling. Keyed by the count so a fresher
 * server value (after navigating) replaces the polled one.
 */
export async function NotificationBell({ userId }: NotificationBellProps) {
  const unread = await countUnread(userId);
  return <NotificationBellLink key={unread} initialCount={unread} />;
}
