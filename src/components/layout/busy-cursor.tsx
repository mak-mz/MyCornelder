"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Give up on a navigation that never finishes (e.g. a download link). */
const NAVIGATION_TIMEOUT_MS = 15_000;
const OFFSET_PX = 14;

function isInternalNavigation(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const anchor = (event.target as Element | null)?.closest("a");
  if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download"))
    return false;
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  return url.pathname + url.search !== window.location.pathname + window.location.search;
}

/**
 * While the app is working, the Cornelder emblem (the favicon) spins next to
 * the mouse pointer and the cursor shows "progress". "Working" means a page
 * navigation in flight, or any element marked aria-busy (every form button
 * sets it while its action runs). Skipped on touch-only devices.
 */
export function BusyCursor() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);
  const [ariaBusy, setAriaBusy] = useState(false);
  const badgeRef = useRef<HTMLDivElement>(null);
  const busy = navigating || ariaBusy;

  // A finished navigation changes the URL: stop showing it.
  useEffect(() => {
    const timer = window.setTimeout(() => setNavigating(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname, searchParams]);

  useEffect(() => {
    let timeout: number | undefined;
    const onClick = (event: MouseEvent) => {
      if (!isInternalNavigation(event)) return;
      setNavigating(true);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setNavigating(false), NAVIGATION_TIMEOUT_MS);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      window.clearTimeout(timeout);
    };
  }, []);

  useEffect(() => {
    const check = () =>
      setAriaBusy(document.querySelector('[aria-busy="true"]') !== null);
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-busy"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (busy) root.dataset.busy = "true";
    else delete root.dataset.busy;
  }, [busy]);

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const onMove = (event: PointerEvent) => {
      const badge = badgeRef.current;
      if (badge) {
        badge.style.transform = `translate3d(${event.clientX + OFFSET_PX}px, ${event.clientY + OFFSET_PX}px, 0)`;
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div
      ref={badgeRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[100] hidden transition-opacity duration-150 [@media(pointer:fine)]:block"
      style={{ opacity: busy ? 1 : 0 }}
    >
      <div className="flex size-7 items-center justify-center rounded-full bg-white shadow-md ring-2 ring-[var(--color-accent)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static emblem */}
        <img src="/brand/icon.png" alt="" className="mc-spin size-5" />
      </div>
    </div>
  );
}
