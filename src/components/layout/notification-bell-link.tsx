"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UNREAD_POLL_MS } from "@/modules/notifications/preferences";

const MAX_SHOWN = 99;

async function fetchUnread(): Promise<number | null> {
  try {
    const response = await fetch("/api/notifications/unread", { cache: "no-store" });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const count =
      typeof body === "object" && body !== null && "count" in body ? body.count : null;
    return typeof count === "number" && count >= 0 ? count : null;
  } catch {
    // Offline or a deploy in progress: keep the last known count.
    return null;
  }
}

/**
 * The top-bar bell. Starts from the server's count, then checks every minute
 * while the tab is visible, and right away when the employee comes back to it.
 */
export function NotificationBellLink({ initialCount }: { initialCount: number }) {
  const t = useTranslations("notifications");
  const [unread, setUnread] = useState(initialCount);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const count = await fetchUnread();
      if (!cancelled && count !== null) setUnread(count);
    };
    const timer = window.setInterval(refresh, UNREAD_POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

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
          {unread > MAX_SHOWN ? `${MAX_SHOWN}+` : unread}
        </span>
      ) : null}
    </Link>
  );
}
