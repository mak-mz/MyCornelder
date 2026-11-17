import type { PermissionKey } from "@/modules/authorization/permissions";

export type NavLabelKey =
  | "home"
  | "news"
  | "pulse"
  | "directory"
  | "documents"
  | "events"
  | "onCall"
  | "menu"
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
  { key: "menu", href: "/menu" },
  { key: "departments", href: "/departments", permission: "departments:view" },
  { key: "services", href: "/services", permission: "services:view" },
  { key: "feedback", href: "/feedback", permission: "feedback:submit" },
  { key: "recognition", href: "/recognition", permission: "recognition:view" },
  { key: "play", href: "/play", permission: "play:view" },
  { key: "admin", href: "/admin", permission: "admin:access" },
];

/**
 * Items an administrator may hide from the menu: all but Administration, so
 * administrators always keep their way back to the settings.
 */
export const HIDEABLE_NAV_KEYS: readonly NavLabelKey[] = NAV_ITEMS.map(
  (item) => item.key,
).filter((key) => key !== "admin");

/** Reads the stored list of hidden items, ignoring anything unknown. */
export function parseHiddenNav(value: unknown): NavLabelKey[] {
  if (!Array.isArray(value)) return [];
  return HIDEABLE_NAV_KEYS.filter((key) => value.includes(key));
}

/**
 * Filters the navigation to what the user's permissions allow, minus the
 * items an administrator has hidden.
 */
export function visibleNavItems(
  permissions: ReadonlySet<string>,
  hidden: readonly NavLabelKey[] = [],
): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      !hidden.includes(item.key) &&
      (!item.permission || permissions.has(item.permission)),
  );
}

/** True when `pathname` is the item itself or one of its sub-routes. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
