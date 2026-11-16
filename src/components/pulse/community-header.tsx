import { Globe, Lock } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { type SectionNavLink, SectionNav } from "@/components/layout/section-nav";
import { Badge } from "@/components/ui/badge";
import type { GroupPage } from "@/modules/pulse/groups-queries";
import { GroupMembershipButton } from "./group-membership-button";

/** Cover, name, visibility, size, membership buttons and the community tabs. */
export async function CommunityHeader({ group }: { group: GroupPage }) {
  const t = await getTranslations("pulse.community");
  const tc = await getTranslations("pulse.communities");
  const base = `/pulse/communities/${group.slug}`;
  const tabs: SectionNavLink[] = [
    { href: base, label: t("tabs.posts"), exact: true },
    { href: `${base}/members`, label: t("tabs.members") },
    ...(group.abilities.canManage
      ? [{ href: `${base}/manage`, label: t("tabs.manage") }]
      : []),
  ];
  const { abilities } = group;

  return (
    <div className="border-border bg-surface overflow-hidden rounded-lg border">
      {group.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
        <img src={group.coverUrl} alt="" className="h-32 w-full object-cover sm:h-40" />
      ) : (
        <div className="bg-primary h-16" aria-hidden="true" />
      )}
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-xl font-semibold tracking-tight">{group.name}</h2>
            <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="neutral" className="gap-1">
                {group.visibility === "PRIVATE" ? (
                  <Lock className="size-3" aria-hidden="true" />
                ) : (
                  <Globe className="size-3" aria-hidden="true" />
                )}
                {group.visibility === "PRIVATE" ? tc("private") : tc("public")}
              </Badge>
              {tc("members", { count: group.memberCount })}
            </p>
          </div>
          <GroupMembershipButton
            groupId={group.id}
            canJoin={abilities.canJoin}
            canRespondToInvite={abilities.canRespondToInvite}
            canLeave={abilities.canLeave}
          />
        </div>
        {group.description ? (
          <p className="text-sm whitespace-pre-line">{group.description}</p>
        ) : null}
        {abilities.canRespondToInvite ? (
          <p className="text-muted-foreground text-sm">{t("invitedNotice")}</p>
        ) : null}
      </div>
      <div className="px-4">
        <SectionNav links={tabs} label={t("tabs.label")} />
      </div>
    </div>
  );
}
