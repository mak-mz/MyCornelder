import { Bell } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { countUnread } from "@/modules/notifications/queries";

interface NotificationBellProps {
  userId: string;
}

/** Server component: unread badge + link to the notifications page. */
export async function NotificationBell({ userId }: NotificationBellProps) {
  const [unread, t] = await Promise.all([
    countUnread(userId),
    getTranslations("notifications"),
  ]);
  const label = unread > 0 ? t("unreadLabel", { count: unread }) : t("title");

  return (
    <Link
      href="/notifications"
      aria-label={label}
      className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative")}
    >
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="bg-accent text-accent-foreground absolute -top-0.5 -right-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1 text-[10px] leading-5 font-bold"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
