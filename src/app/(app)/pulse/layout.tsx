import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { type SectionNavLink, SectionNav } from "@/components/layout/section-nav";
import { PulseSidebar } from "@/components/pulse/pulse-sidebar";
import { requirePermission } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { canAdministerPulse } from "@/modules/pulse/admin-access";
import { getPulseSidebar } from "@/modules/pulse/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse");
  return { title: { template: `%s · ${t("name")}`, default: t("name") } };
}

interface PulseLink {
  key:
    | "home"
    | "communities"
    | "ideas"
    | "people"
    | "recognition"
    | "events"
    | "notifications";
  href: string;
  exact?: boolean;
  permission?: PermissionKey;
}

/**
 * People, recognition, events and notifications are the intranet's existing
 * modules (no duplicates); Pulse links to them from its own section tabs.
 */
const LINKS: readonly PulseLink[] = [
  { key: "home", href: "/pulse", exact: true },
  { key: "communities", href: "/pulse/communities" },
  { key: "ideas", href: "/pulse/ideas", permission: "ideas:submit" },
  { key: "people", href: "/directory", permission: "directory:view" },
  { key: "recognition", href: "/recognition", permission: "recognition:view" },
  { key: "events", href: "/events", permission: "events:view" },
  { key: "notifications", href: "/notifications" },
];

export default async function PulseLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("pulse:view");
  const [t, sidebar] = await Promise.all([
    getTranslations("pulse"),
    getPulseSidebar(user),
  ]);
  const sectionLinks: SectionNavLink[] = LINKS.filter(
    (link) => !link.permission || can(user.principal, link.permission),
  ).map((link) => ({ href: link.href, exact: link.exact, label: t(`nav.${link.key}`) }));
  const links: SectionNavLink[] = canAdministerPulse(user.principal)
    ? [...sectionLinks, { href: "/admin/pulse", label: t("nav.admin") }]
    : sectionLinks;

  return (
    <div className="space-y-6">
      <header className="border-accent space-y-0.5 border-l-4 pl-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("name")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("tagline")} <span className="text-foreground/70">{t("message")}</span>
        </p>
      </header>
      <SectionNav links={links} label={t("nav.label")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">{children}</div>
        <PulseSidebar data={sidebar} />
      </div>
    </div>
  );
}
