"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { archiveGroupAction } from "@/modules/pulse/groups-actions";

/** Archives a community (posts are kept; it disappears from Pulse). */
export function ArchiveGroupButton({ groupId }: { groupId: string }) {
  const t = useTranslations("pulse.community");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <Button
        variant="danger"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t("confirmArchive"))) return;
          startTransition(async () => {
            const result = await archiveGroupAction(groupId);
            if (result.ok) router.push("/pulse/communities");
            else setError(result.error);
          });
        }}
      >
        {t("archive")}
      </Button>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
