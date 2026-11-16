"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import { joinGroupAction, leaveGroupAction } from "@/modules/pulse/groups-actions";

interface GroupMembershipButtonProps {
  groupId: string;
  canJoin: boolean;
  canRespondToInvite: boolean;
  canLeave: boolean;
}

/** Join, accept or decline an invitation, or leave. */
export function GroupMembershipButton({
  groupId,
  canJoin,
  canRespondToInvite,
  canLeave,
}: GroupMembershipButtonProps) {
  const t = useTranslations("pulse.community");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setError("");
      const result = await action();
      if (!result.ok) setError(result.error);
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canJoin ? (
          <Button disabled={pending} onClick={() => run(() => joinGroupAction(groupId))}>
            {t("join")}
          </Button>
        ) : null}
        {canRespondToInvite ? (
          <>
            <Button
              disabled={pending}
              onClick={() => run(() => joinGroupAction(groupId))}
            >
              {t("acceptInvite")}
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => run(() => leaveGroupAction(groupId))}
            >
              {t("declineInvite")}
            </Button>
          </>
        ) : null}
        {canLeave ? (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              if (window.confirm(t("confirmLeave"))) run(() => leaveGroupAction(groupId));
            }}
          >
            {t("leave")}
          </Button>
        ) : null}
      </div>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
