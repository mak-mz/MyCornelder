"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export interface PlayNavLink {
  key: string;
  href: string;
  /** Active only on this exact path (section home pages). */
  exact?: boolean;
}

function isActive(pathname: string, link: PlayNavLink): boolean {
  if (link.exact) return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

/** Section tabs of CdM Play; scrolls horizontally on phones. */
export function PlayNav({ links, label }: { links: PlayNavLink[]; label: string }) {
  const pathname = usePathname();
  const t = useTranslations("play.nav");
  return (
    <nav
      aria-label={label}
      className="border-border -mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max gap-1">
        {links.map((link) => {
          const active = isActive(pathname, link);
          return (
            <li key={link.key}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium transition-colors",
                  active
                    ? "border-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {t(link.key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
