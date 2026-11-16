import type { PermissionKey } from "@/modules/authorization/permissions";

export type NavLabelKey =
  | "home"
  | "news"
  | "pulse"
  | "directory"
  | "documents"
  | "events"
  | "onCall"
  | "departments"
  | "services"
  | "feedback"
  | "recognition"
  | "play"
  | "admin";

/**
 * Serialisable navigation entry. It crosses the server → client boundary, so
 * it must not carry functions; icons are resolved on the client by `key`
 * (see `nav-icons.ts`).
 */
export interface NavItem {
  key: NavLabelKey;
  href: string;
  /** Shown only when the user holds this permission. `undefined` = always. */
  permission?: PermissionKey;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", href: "/" },
  { key: "news", href: "/news", permission: "news:view" },
  { key: "pulse", href: "/pulse", permission: "pulse:view" },
  { key: "directory", href: "/directory", permission: "directory:view" },
  { key: "documents", href: "/documents", permission: "documents:view" },
  { key: "events", href: "/events", permission: "events:view" },
  { key: "onCall", href: "/on-call" },
  { key: "departments", href: "/departments", permission: "departments:view" },
  { key: "services", href: "/services", permission: "services:view" },
  { key: "feedback", href: "/feedback", permission: "feedback:submit" },
  { key: "recognition", href: "/recognition", permission: "recognition:view" },
  { key: "play", href: "/play", permission: "play:view" },
  { key: "admin", href: "/admin", permission: "admin:access" },
];

/** Filters the navigation to what the user's permissions allow. */
export function visibleNavItems(permissions: ReadonlySet<string>): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.permission || permissions.has(item.permission));
}

/** True when `pathname` is the item itself or one of its sub-routes. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
