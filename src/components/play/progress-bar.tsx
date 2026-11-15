import { cn } from "@/lib/utils";

interface ProgressBarProps {
  /** 0–100 */
  value: number;
  label: string;
  className?: string;
  tone?: "primary" | "accent";
}

/** Accessible progress bar; the fill eases in unless reduced motion is set. */
export function ProgressBar({
  value,
  label,
  className,
  tone = "primary",
}: ProgressBarProps) {
  const percent = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn(
        "bg-surface-muted h-2 w-full overflow-hidden rounded-full",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none",
          tone === "accent" ? "bg-accent" : "bg-primary",
        )}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
