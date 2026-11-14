import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CurrentUser } from "@/lib/auth/principal";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { NotificationBell } from "./notification-bell";
import type { NavItem } from "./nav-items";
import { UserMenu } from "./user-menu";

interface TopbarProps {
  user: CurrentUser;
  navItems: readonly NavItem[];
}

export function Topbar({ user, navItems }: TopbarProps) {
  const t = useTranslations("common");

  return (
    <header className="border-border bg-surface/95 sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 backdrop-blur sm:px-6">
      <MobileNav items={navItems} />
      <div className="lg:hidden">
        <Brand tone="light" />
      </div>

      {/* Global search lands in Phase 4; the control is present so the layout is final. */}
      <div className="ml-auto hidden max-w-md flex-1 items-center md:flex">
        <label className="relative w-full">
          <span className="sr-only">{t("search")}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            disabled
            placeholder={t("searchPlaceholder")}
            className="border-border bg-surface-muted placeholder:text-muted-foreground h-10 w-full rounded-md border pr-3 pl-9 text-sm disabled:cursor-not-allowed"
          />
        </label>
      </div>

      <div className="ml-auto flex items-center gap-1 md:ml-4">
        <NotificationBell userId={user.id} />
        <UserMenu displayName={user.displayName} jobTitle={user.jobTitle} />
      </div>
    </header>
  );
}
