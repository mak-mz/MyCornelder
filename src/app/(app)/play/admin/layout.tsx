import { forbidden } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { type PlayNavLink, PlayNav } from "@/components/play/play-nav";
import { requireUser } from "@/lib/auth/principal";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { can } from "@/modules/authorization/policy";

const LINKS: (PlayNavLink & { permission: PermissionKey })[] = [
  { key: "adminDashboard", href: "/play/admin", exact: true, permission: "play:manage" },
  { key: "adminChallenges", href: "/play/admin/challenges", permission: "play:manage" },
  {
    key: "adminSubmissions",
    href: "/play/admin/submissions",
    permission: "play:validate",
  },
  { key: "adminEmployees", href: "/play/admin/employees", permission: "play:manage" },
  { key: "adminPoints", href: "/play/admin/points", permission: "play:manage" },
  { key: "adminBadges", href: "/play/admin/badges", permission: "play:manage" },
  { key: "adminRules", href: "/play/admin/rules", permission: "play:manage" },
  { key: "adminReports", href: "/play/admin/reports", permission: "play:manage" },
  { key: "adminSettings", href: "/play/admin/settings", permission: "play:manage" },
];

/** Only CdM Play managers and validators reach the administration. */
export default async function PlayAdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (!can(user.principal, "play:manage") && !can(user.principal, "play:validate"))
    forbidden();
  const t = await getTranslations("play.nav");
  const links: PlayNavLink[] = LINKS.filter((link) =>
    can(user.principal, link.permission),
  ).map((link) => ({ key: link.key, href: link.href, exact: link.exact }));
  return (
    <div className="space-y-5">
      <PlayNav links={links} label={t("adminLabel")} />
      {children}
    </div>
  );
}
