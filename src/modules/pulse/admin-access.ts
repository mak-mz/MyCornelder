import { type Principal, can } from "@/modules/authorization/policy";
import type { PermissionKey } from "@/modules/authorization/permissions";

/**
 * The CdM Pulse administration tabs and who sees each one. Every page checks
 * its own permission again on the server; this list only decides what is
 * shown and where /admin/pulse sends someone first.
 */
export const PULSE_ADMIN_TABS = [
  { key: "moderation", href: "/admin/pulse", permission: "pulse:moderate" },
  {
    key: "communities",
    href: "/admin/pulse/communities",
    permission: "pulse:groups_manage",
  },
  { key: "analytics", href: "/admin/pulse/analytics", permission: "pulse:analytics" },
  { key: "points", href: "/admin/pulse/points", permission: "play:manage" },
] as const satisfies readonly { key: string; href: string; permission: PermissionKey }[];

export type PulseAdminTab = (typeof PULSE_ADMIN_TABS)[number];

/** Permissions that open the Pulse administration (any one is enough). */
export const PULSE_ADMIN_PERMISSIONS: readonly PermissionKey[] = PULSE_ADMIN_TABS.map(
  (tab) => tab.permission,
);

export function pulseAdminTabs(principal: Principal): PulseAdminTab[] {
  return PULSE_ADMIN_TABS.filter((tab) => can(principal, tab.permission));
}

export function canAdministerPulse(principal: Principal): boolean {
  return pulseAdminTabs(principal).length > 0;
}
