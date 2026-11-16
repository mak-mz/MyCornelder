"use client";

import { Menu, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { AppVersion } from "./app-version";
import { Brand } from "./brand";
import type { SpotlightData } from "@/modules/dashboard/spotlight";
import type { NavItem } from "./nav-items";
import { SidebarNav } from "./sidebar";

interface MobileNavProps {
  items: readonly NavItem[];
  /** Same rotating highlights as the desktop sidebar, below the links. */
  spotlight?: SpotlightData | null;
}

/** Off-canvas drawer for small screens. Closes on Escape and on navigation. */
export function MobileNav({ items, spotlight = null }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const t = useTranslations("nav");
  const drawerId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("openMenu")}
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen(true)}
      >
        <Menu className="size-5" />
      </Button>

      {/* Portal to <body>: the top bar's backdrop blur would otherwise trap
          this fixed drawer inside the 64 px bar. */}
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex lg:hidden">
              {/* Backdrop: pointer-only dismiss; keyboard users have Escape and the close button. */}
              <div
                className="absolute inset-0 bg-black/50"
                aria-hidden="true"
                onClick={() => setOpen(false)}
              />
              <div
                id={drawerId}
                role="dialog"
                aria-modal="true"
                aria-label={t("mainNavigation")}
                className="bg-sidebar relative flex h-full w-72 max-w-[85vw] flex-col shadow-xl"
              >
                <div className="border-sidebar-border flex h-16 items-center justify-between border-b px-4">
                  <Brand width={132} />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-sidebar-foreground hover:bg-white/10 hover:text-white"
                    aria-label={t("closeMenu")}
                    onClick={() => setOpen(false)}
                  >
                    <X className="size-5" />
                  </Button>
                </div>
                <SidebarNav
                  items={items}
                  spotlight={spotlight}
                  onNavigate={() => setOpen(false)}
                />
                <div className="border-sidebar-border text-sidebar-foreground/60 border-t px-5 py-3 text-[11px]">
                  <AppVersion />
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
