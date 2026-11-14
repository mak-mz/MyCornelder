import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/** Release shown in the footer: `package.json` version plus the build's commit. */
export function AppVersion({ className }: { className?: string }) {
  const t = useTranslations("app");
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";
  const commit = process.env.NEXT_PUBLIC_APP_COMMIT;

  return (
    <p className={cn("tabular-nums", className)}>
      {t("version", { version })}
      {commit ? <span title={t("commit")}> · {commit}</span> : null}
    </p>
  );
}
