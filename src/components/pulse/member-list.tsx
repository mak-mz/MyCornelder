"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";
import type { GroupMemberView } from "@/modules/pulse/groups-queries";
import { removeMemberAction, setMemberRoleAction } from "@/modules/pulse/groups-actions";

interface MemberListProps {
  groupId: string;
  members: GroupMemberView[];
  viewerId: string;
  canManage: boolean;
}

/** Community members; administrators can change roles and remove people. */
export function MemberList({ groupId, members, viewerId, canManage }: MemberListProps) {
  const t = useTranslations("pulse.members");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      setError("");
      const result = await action();
      if (!result.ok) setError(result.error);
    });

  return (
    <div className="space-y-3">
      {error ? <Alert variant="danger">{error}</Alert> : null}
      {members.length === 0 ? (
        <p className="text-muted-foreground border-border bg-surface rounded-lg border p-4 text-sm">
          {t("empty")}
        </p>
      ) : null}
      <ul
        hidden={members.length === 0}
        className="divide-border border-border bg-surface divide-y rounded-lg border"
      >
        {members.map((member) => (
          <li
            key={member.userId}
            className="flex flex-wrap items-center gap-3 px-4 py-3"
            aria-label={member.displayName}
          >
            <Avatar name={member.displayName} src={member.photoUrl} size="md" />
            <div className="min-w-0 flex-1">
              <Link
                href={`/directory/${member.userId}`}
                className="block truncate font-medium hover:underline"
              >
                {member.displayName}
              </Link>
              <p className="text-muted-foreground truncate text-xs">
                {[member.jobTitle, member.department].filter(Boolean).join(" · ")}
              </p>
            </div>
            {member.status === "INVITED" ? (
              <Badge variant="warning">{t("invited")}</Badge>
            ) : member.role === "ADMIN" ? (
              <Badge variant="info">{t("admin")}</Badge>
            ) : null}
            {canManage && member.userId !== viewerId ? (
              <div className="flex gap-1">
                {member.status === "ACTIVE" ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        setMemberRoleAction(
                          groupId,
                          member.userId,
                          member.role === "ADMIN" ? "MEMBER" : "ADMIN",
                        ),
                      )
                    }
                  >
                    {member.role === "ADMIN" ? t("demote") : t("promote")}
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    if (
                      window.confirm(t("confirmRemove", { name: member.displayName }))
                    ) {
                      run(() => removeMemberAction(groupId, member.userId));
                    }
                  }}
                >
                  {member.status === "INVITED" ? t("withdraw") : t("remove")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
