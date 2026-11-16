"use client";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { restoreGroupAction } from "@/modules/pulse/moderation-actions";

export function RestoreGroupButton({ groupId }: { groupId: string }) {
  const t = useTranslations("pulseAdmin.communities");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="space-y-1">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError("");
            const result = await restoreGroupAction(groupId);
            if (!result.ok) setError(result.error);
          })
        }
      >
        <RotateCcw aria-hidden="true" />
        {t("restore")}
      </Button>
      {error ? (
        <p role="alert" className="text-danger text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}
