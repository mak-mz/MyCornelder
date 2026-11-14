import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { visibleNavItems } from "@/components/layout/nav-items";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { requireUser } from "@/lib/auth/principal";

interface AppLayoutProps {
  children: ReactNode;
}

/** Authenticated application shell: sidebar (desktop), topbar and content area. */
export default async function AppLayout({ children }: AppLayoutProps) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/change-password");
  const t = await getTranslations("nav");
  const navItems = visibleNavItems(user.principal.permissions);

  return (
    <div className="min-h-full">
      <a href="#main-content" className="skip-link">
        {t("skipToContent")}
      </a>
      <Sidebar items={navItems} />
      <div className="flex min-h-screen flex-col lg:pl-64">
        <Topbar user={user} navItems={navItems} />
        <main
          id="main-content"
          className="flex-1 px-4 py-6 sm:px-6 lg:px-8"
          tabIndex={-1}
        >
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
