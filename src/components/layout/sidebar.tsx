"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { SpotlightData } from "@/modules/dashboard/spotlight";
import { AppVersion } from "./app-version";
import { Brand } from "./brand";
import { NAV_ICONS } from "./nav-icons";
import { type NavItem, isActivePath } from "./nav-items";
import { useShell } from "./shell-frame";
import { SidebarSpotlight } from "./sidebar-spotlight";

interface SidebarNavProps {
  items: readonly NavItem[];
  onNavigate?: () => void;
  /** Rotating highlights below the links; null when they failed to load. */
  spotlight?: SpotlightData | null;
}

/**
 * Navigation list shared by the desktop sidebar and the mobile drawer. The
 * highlights scroll with the links: at the bottom when there is room, one
 * scroll away on short screens, so they never disappear. On short desktop
 * screens the links tighten (`short` / `shorter` in globals.css) so the
 * highlights fit without scrolling.
 */
export function SidebarNav({ items, onNavigate, spotlight = null }: SidebarNavProps) {
  return (
    <div className="shorter:py-1.5 flex-1 overflow-x-hidden overflow-y-auto px-3 py-2 lg:group-data-[sidebar=collapsed]/shell:px-2">
      <div className="flex min-h-full flex-col">
        <NavLinks items={items} onNavigate={onNavigate} />
        {spotlight ? (
          <div className="short:pt-3 mt-auto pt-4 lg:group-data-[sidebar=collapsed]/shell:hidden">
            <SidebarSpotlight data={spotlight} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function NavLinks({ items, onNavigate }: Pick<SidebarNavProps, "items" | "onNavigate">) {
  const pathname = usePathname();
  const t = useTranslations("nav");

  return (
    <nav aria-label={t("mainNavigation")}>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = NAV_ICONS[item.key];
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={t(item.key)}
                className={cn(
                  "group short:py-1.5 short:text-[13px] shorter:py-1 flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors lg:group-data-[sidebar=collapsed]/shell:justify-center lg:group-data-[sidebar=collapsed]/shell:px-0",
                  active
                    ? "bg-sidebar-active text-sidebar-active-foreground"
                    : "text-sidebar-foreground hover:bg-white/8 hover:text-white",
                )}
              >
                <Icon
                  className={cn(
                    "size-[18px] shrink-0",
                    active
                      ? "text-gold"
                      : "text-sidebar-foreground/80 group-hover:text-white",
                  )}
                  aria-hidden="true"
                />
                <span className="truncate lg:group-data-[sidebar=collapsed]/shell:sr-only">
                  {t(item.key)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

interface SidebarProps {
  items: readonly NavItem[];
  /** Rotating highlights below the navigation; null when they failed to load. */
  spotlight?: SpotlightData | null;
}

/** Fixed desktop sidebar (hidden below `lg`). */
export function Sidebar({ items, spotlight = null }: SidebarProps) {
  const t = useTranslations("app");
  const tNav = useTranslations("nav");
  const { collapsed, toggle } = useShell();

  return (
    <aside className="lg:border-sidebar-border lg:bg-sidebar hidden transition-[width] duration-200 lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:group-data-[sidebar=collapsed]/shell:w-16">
      {/* Same height as the top bar so both bottom borders form one line. */}
      <div className="border-sidebar-border flex h-16 shrink-0 items-center justify-center border-b px-5 lg:group-data-[sidebar=collapsed]/shell:px-2 lg:group-data-[sidebar=expanded]/shell:justify-start">
        {collapsed ? <Brand compact /> : <Brand width={140} />}
      </div>
      <SidebarNav items={items} spotlight={spotlight} />
      <div className="border-sidebar-border text-sidebar-foreground/70 short:hidden shrink-0 border-t px-5 py-4 text-[11px] leading-relaxed lg:group-data-[sidebar=collapsed]/shell:hidden">
        <p>{t("company")}</p>
        <p>{t("tagline")}</p>
        <AppVersion className="text-sidebar-foreground/55 mt-2" />
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        aria-label={collapsed ? tNav("expandMenu") : tNav("collapseMenu")}
        title={collapsed ? tNav("expandMenu") : tNav("collapseMenu")}
        className="border-sidebar-border text-sidebar-foreground/80 shorter:h-9 flex h-11 shrink-0 items-center justify-center gap-2 border-t text-xs hover:bg-white/8 hover:text-white"
      >
        {collapsed ? (
          <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
        ) : (
          <>
            <PanelLeftClose className="size-[18px]" aria-hidden="true" />
            {tNav("collapseMenu")}
          </>
        )}
      </button>
    </aside>
  );
}
