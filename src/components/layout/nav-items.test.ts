import { describe, expect, it } from "vitest";
import {
  HIDEABLE_NAV_KEYS,
  NAV_ITEMS,
  isActivePath,
  parseHiddenNav,
  visibleNavItems,
} from "./nav-items";

describe("visibleNavItems", () => {
  it("always shows Home and On call, and hides permission-gated items", () => {
    const items = visibleNavItems(new Set());
    expect(items.map((item) => item.key)).toEqual(["home", "onCall", "menu"]);
  });

  it("shows exactly the items whose permission is held", () => {
    const items = visibleNavItems(new Set(["news:view", "admin:access"]));
    expect(items.map((item) => item.key)).toEqual([
      "home",
      "news",
      "onCall",
      "menu",
      "admin",
    ]);
  });

  it("shows CdM Pulse only with pulse:view", () => {
    expect(visibleNavItems(new Set()).some((item) => item.key === "pulse")).toBe(false);
    const items = visibleNavItems(new Set(["pulse:view"]));
    expect(items.find((item) => item.key === "pulse")?.href).toBe("/pulse");
  });

  it("preserves the declared order", () => {
    const all = visibleNavItems(
      new Set(NAV_ITEMS.flatMap((item) => (item.permission ? [item.permission] : []))),
    );
    expect(all.map((item) => item.key)).toEqual(NAV_ITEMS.map((item) => item.key));
  });
});

describe("hidden menu items", () => {
  const everything = new Set(
    NAV_ITEMS.flatMap((item) => (item.permission ? [item.permission] : [])),
  );

  it("leaves out the items an administrator hid", () => {
    const items = visibleNavItems(everything, ["pulse", "play"]);
    expect(items.map((item) => item.key)).not.toContain("pulse");
    expect(items.map((item) => item.key)).not.toContain("play");
    expect(items).toHaveLength(NAV_ITEMS.length - 2);
  });

  it("never lets Administration be hidden", () => {
    expect(HIDEABLE_NAV_KEYS).not.toContain("admin");
    expect(parseHiddenNav(["admin", "news"])).toEqual(["news"]);
  });

  it("ignores a missing or malformed setting", () => {
    expect(parseHiddenNav(undefined)).toEqual([]);
    expect(parseHiddenNav("news")).toEqual([]);
    expect(parseHiddenNav(["nope", 3])).toEqual([]);
  });
});

describe("isActivePath", () => {
  it("matches home only exactly", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/news", "/")).toBe(false);
  });

  it("matches a section and its sub-routes", () => {
    expect(isActivePath("/news", "/news")).toBe(true);
    expect(isActivePath("/news/abc", "/news")).toBe(true);
    expect(isActivePath("/newsletter", "/news")).toBe(false);
  });
});
