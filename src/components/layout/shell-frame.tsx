"use client";

import { type ReactNode, createContext, useCallback, useContext, useState } from "react";
import { SIDEBAR_COOKIE } from "./sidebar-cookie";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

interface ShellState {
  collapsed: boolean;
  toggle: () => void;
}

const ShellContext = createContext<ShellState>({ collapsed: false, toggle: () => {} });

export function useShell(): ShellState {
  return useContext(ShellContext);
}

/**
 * Root of the signed-in layout. Exposes `data-sidebar` so CSS can resize the
 * sidebar and content together; the choice is kept in a cookie so the server
 * renders the same state on the next visit (no layout jump).
 */
export function ShellFrame({
  initialCollapsed,
  children,
}: {
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = useCallback(() => {
    setCollapsed((current) => {
      const next = !current;
      document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
      return next;
    });
  }, []);

  return (
    <ShellContext.Provider value={{ collapsed, toggle }}>
      <div
        className="group/shell min-h-full"
        data-sidebar={collapsed ? "collapsed" : "expanded"}
      >
        {children}
      </div>
    </ShellContext.Provider>
  );
}
