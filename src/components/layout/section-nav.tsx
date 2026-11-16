"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface SectionNavLink {
  href: string;
  label: string;
  /** Active only on this exact path (section home pages). */
  exact?: boolean;
}

export function isSectionLinkActive(pathname: string, link: SectionNavLink): boolean {
  if (link.exact) return pathname === link.href;
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

/** Section tabs (CdM Play, CdM Pulse); scrolls horizontally on phones. */
export function SectionNav({ links, label }: { links: SectionNavLink[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="border-border -mx-4 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max gap-1">
        {links.map((link) => {
          const active = isSectionLinkActive(pathname, link);
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium transition-colors motion-reduce:transition-none",
                  active
                    ? "border-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
