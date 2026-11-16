import { Search } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/auth/principal";
import type { SpotlightData } from "@/modules/dashboard/spotlight";
import { profilePhotoUrl } from "@/lib/photos";
import { BeiraWeather } from "./beira-weather";
import { Brand } from "./brand";
import { LanguageSwitch } from "./language-switch";
import { MobileNav } from "./mobile-nav";
import type { NavItem } from "./nav-items";
import { NotificationBell } from "./notification-bell";
import { TopbarClock } from "./topbar-clock";
import { UserMenu } from "./user-menu";

interface TopbarProps {
  user: CurrentUser;
  navItems: readonly NavItem[];
  /** Highlights for the mobile menu; null when they failed to load. */
  spotlight?: SpotlightData | null;
}

/** Date, time and Beira weather, shared by both layouts below. */
function TodayInfo() {
  return (
    <>
      <TopbarClock />
      <Suspense fallback={null}>
        <span className="bg-border h-4 w-px" aria-hidden="true" />
        <BeiraWeather />
      </Suspense>
    </>
  );
}

/**
 * Top bar. Wide screens (xl): one row with date, time, weather, search,
 * language and account. Smaller screens: a compact first row (menu, logo,
 * search, notifications, account) and a second strip with date, time,
 * weather and the PT/EN switch, so nothing is hidden or squeezed on phones.
 */
export function Topbar({ user, navItems, spotlight = null }: TopbarProps) {
  const t = useTranslations("common");

  return (
    <header className="border-border bg-surface/95 sticky top-0 z-30 border-b backdrop-blur">
      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <MobileNav items={navItems} spotlight={spotlight} />
        <div className="min-w-0 lg:hidden">
          <Brand tone="light" width={118} />
        </div>

        <div className="text-foreground hidden items-center gap-4 xl:flex">
          <TodayInfo />
        </div>

        <form
          action="/search"
          method="get"
          role="search"
          className="ml-auto hidden max-w-md min-w-0 flex-1 items-center md:flex"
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

        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 md:ml-4">
          <div className="hidden xl:block">
            <LanguageSwitch />
          </div>
          {/* Below md there is no room for the search box; link to the search page. */}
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
      </div>

      {/* Second strip below xl: date, time, weather and language. */}
      <div className="border-border text-foreground flex h-10 items-center gap-3 border-t px-3 text-sm sm:px-6 xl:hidden">
        <TodayInfo />
        <div className="ml-auto">
          <LanguageSwitch />
        </div>
      </div>
    </header>
  );
}
