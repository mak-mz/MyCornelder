import { Search } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/principal";
import { profilePhotoUrl } from "@/lib/photos";
import { BeiraWeather } from "./beira-weather";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";
import { MobileNav } from "./mobile-nav";
import { NotificationBell } from "./notification-bell";
import { TopbarClock } from "./topbar-clock";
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
        <Brand tone="light" width={128} />
      </div>

      {/* Date, time and Beira weather: wide screens only, where there is room. */}
      <div className="text-foreground hidden items-center gap-4 xl:flex">
        <TopbarClock />
        <Suspense fallback={null}>
          <span className="bg-border h-5 w-px" aria-hidden="true" />
          <BeiraWeather />
        </Suspense>
      </div>

      <form
        action="/search"
        method="get"
        role="search"
        className="ml-auto hidden max-w-md flex-1 items-center md:flex"
      >
        <label className="relative w-full">
          <span className="sr-only">{t("search")}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            name="q"
            placeholder={t("searchPlaceholder")}
            className="border-border bg-surface-muted placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-ring h-10 w-full rounded-md border pr-3 pl-9 text-sm focus-visible:outline-2"
          />
        </label>
      </form>

      <div className="ml-auto flex items-center gap-1 md:ml-4">
        <LanguageSwitch />
        {/* Small screens have no room for the search box; link to the search page. */}
        <Link
          href="/search"
          aria-label={t("search")}
          className={buttonVariants({
            variant: "ghost",
            size: "icon",
            className: "md:hidden",
          })}
        >
          <Search className="size-5" aria-hidden="true" />
        </Link>
        <NotificationBell userId={user.id} />
        <UserMenu
          displayName={user.displayName}
          jobTitle={user.jobTitle}
          photoUrl={profilePhotoUrl(user.id, user.photoKey)}
        />
      </div>
    </header>
  );
}
