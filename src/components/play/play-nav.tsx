"use client";

import { useTranslations } from "next-intl";
import { SectionNav } from "@/components/layout/section-nav";

export interface PlayNavLink {
  key: string;
  href: string;
  /** Active only on this exact path (section home pages). */
  exact?: boolean;
}

/** Section tabs of CdM Play; scrolls horizontally on phones. */
export function PlayNav({ links, label }: { links: PlayNavLink[]; label: string }) {
  const t = useTranslations("play.nav");
  return (
    <SectionNav
      label={label}
      links={links.map((link) => ({
        href: link.href,
        exact: link.exact,
        label: t(link.key),
      }))}
    />
  );
}
