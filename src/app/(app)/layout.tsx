import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { visibleNavItems } from "@/components/layout/nav-items";
import { AppVersion } from "@/components/layout/app-version";
import { ShellFrame } from "@/components/layout/shell-frame";
import { SIDEBAR_COOKIE } from "@/components/layout/sidebar-cookie";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { requireUser } from "@/lib/auth/principal";
import { getSpotlightData } from "@/modules/dashboard/spotlight";
import { getHiddenNavItems } from "@/modules/settings/service";

interface AppLayoutProps {
  children: ReactNode;
}

/** Authenticated application shell: sidebar (desktop), topbar and content area. */
export default async function AppLayout({ children }: AppLayoutProps) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/change-password");
  const [t, spotlight, hiddenNav] = await Promise.all([
    getTranslations("nav"),
    getSpotlightData(user),
    getHiddenNavItems(),
  ]);
  const navItems = visibleNavItems(user.principal.permissions, hiddenNav);
  const shownSpotlight =
    spotlight && hiddenNav.includes("menu") ? { ...spotlight, meal: null } : spotlight;

  const sidebarCookie = (await cookies()).get(SIDEBAR_COOKIE)?.value;

  return (
    <ShellFrame initialCollapsed={sidebarCookie === "collapsed"}>
      <a href="#main-content" className="skip-link">
        {t("skipToContent")}
      </a>
      <Sidebar items={navItems} spotlight={shownSpotlight} />
      <div className="flex min-h-screen flex-col transition-[padding] duration-200 lg:pl-64 lg:group-data-[sidebar=collapsed]/shell:pl-16">
        <Topbar user={user} navItems={navItems} spotlight={shownSpotlight} />
        <main
          id="main-content"
          className="flex-1 px-4 py-6 sm:px-6 lg:px-8"
          tabIndex={-1}
        >
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
        {/* The sidebar footer shows the version on desktop; this covers smaller screens. */}
        <footer className="border-border text-muted-foreground border-t px-4 py-3 text-center text-xs sm:px-6 lg:hidden">
          <AppVersion />
        </footer>
      </div>
    </ShellFrame>
  );
}
