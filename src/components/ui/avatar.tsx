"use client";

import { useState } from "react";
import { cn, initials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  /** Resolved image URL; when absent the initials are shown. */
  src?: string | null;
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  className?: string;
}

const SIZES = {
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-16 text-lg",
  xl: "size-24 text-2xl",
  "2xl": "size-36 text-4xl",
} as const;

/**
 * A round photo. The initials sit underneath, so they show while the photo
 * loads and stay if it fails to load.
 */
export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = Boolean(src) && src !== failedSrc;
  return (
    <span
      className={cn(
        "bg-primary text-primary-foreground relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        SIZES[size],
        className,
      )}
      aria-hidden={showPhoto ? undefined : "true"}
    >
      <span aria-hidden="true">{initials(name)}</span>
      {showPhoto && src ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URLs from private storage
        <img
          src={src}
          alt={name}
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 size-full object-cover object-center"
        />
      ) : null}
    </span>
  );
}
