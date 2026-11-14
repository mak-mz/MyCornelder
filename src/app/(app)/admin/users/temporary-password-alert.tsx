"use client";

import { Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface TemporaryPasswordAlertProps {
  password: string;
}

/** One-time display of a temporary password, with copy-to-clipboard. */
export function TemporaryPasswordAlert({ password }: TemporaryPasswordAlertProps) {
  const t = useTranslations("admin.users");
  const [copied, setCopied] = useState(false);

  return (
    <div
      role="status"
      className="border-warning/40 bg-warning-soft space-y-2 rounded-md border p-4"
    >
      <p className="text-warning text-sm font-semibold">{t("tempPasswordTitle")}</p>
      <p className="text-sm">{t("tempPasswordBody")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="bg-surface rounded border px-3 py-1.5 font-mono text-base tracking-wide">
          {password}
        </code>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <Copy aria-hidden="true" />
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
    </div>
  );
}
