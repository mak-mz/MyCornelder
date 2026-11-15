"use client";

import { ChevronDown, KeyRound, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { signOutAction } from "./sign-out-action";

interface UserMenuProps {
  displayName: string;
  jobTitle: string | null;
  photoUrl?: string | null;
}

export function UserMenu({ displayName, jobTitle, photoUrl }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const tUser = useTranslations("user");
  const tAuth = useTranslations("auth");
  const tAccount = useTranslations("account");

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={tUser("accountMenu")}
        onClick={() => setOpen((value) => !value)}
        className="hover:bg-surface-muted flex items-center gap-2 rounded-md p-1 pr-2 text-left"
      >
        <Avatar name={displayName} src={photoUrl} size="sm" />
        <span className="hidden flex-col leading-tight xl:flex">
          <span className="text-sm font-medium">{displayName}</span>
          {jobTitle ? (
            <span className="text-muted-foreground text-xs">{jobTitle}</span>
          ) : null}
        </span>
        <ChevronDown className="text-muted-foreground size-4" aria-hidden="true" />
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className="border-border bg-surface absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-md border py-1 shadow-lg"
        >
          <Link
            role="menuitem"
            href="/profile"
            onClick={() => setOpen(false)}
            className="hover:bg-surface-muted flex items-center gap-2 px-3 py-2 text-sm"
          >
            <UserRound className="text-muted-foreground size-4" aria-hidden="true" />
            {tUser("myProfile")}
          </Link>
          <Link
            role="menuitem"
            href="/change-password"
            onClick={() => setOpen(false)}
            className="hover:bg-surface-muted flex items-center gap-2 px-3 py-2 text-sm"
          >
            <KeyRound className="text-muted-foreground size-4" aria-hidden="true" />
            {tAccount("link")}
          </Link>
          <form action={signOutAction}>
            <button
              role="menuitem"
              type="submit"
              className="text-danger hover:bg-surface-muted flex w-full items-center gap-2 px-3 py-2 text-sm"
            >
              <LogOut className="size-4" aria-hidden="true" />
              {tAuth("signOut")}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
