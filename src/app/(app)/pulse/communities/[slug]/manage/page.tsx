import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArchiveGroupButton } from "@/components/pulse/archive-group-button";
import { CommunityHeader } from "@/components/pulse/community-header";
import { GroupForm } from "@/components/pulse/group-form";
import { InviteForm } from "@/components/pulse/invite-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { getGroupPage } from "@/modules/pulse/groups-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.community");
  return { title: t("tabs.manage") };
}

/** Group administrators: edit the community, invite colleagues, archive. */
export default async function CommunityManagePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requirePermission("pulse:view");
  const { slug } = await params;
  const group = await getGroupPage(user.principal, slug);
  if (!group || !group.abilities.canManage) notFound();
  const t = await getTranslations("pulse.community");
  return (
    <div className="space-y-4">
      <CommunityHeader group={group} />
      <Card>
        <CardHeader>
          <CardTitle>{t("inviteTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <InviteForm groupId={group.id} />
        </CardContent>
      </Card>
      <GroupForm
        group={{
          id: group.id,
          name: group.name,
          description: group.description,
          visibility: group.visibility,
          coverId: group.coverId,
        }}
      />
      <Card>
        <CardHeader>
          <CardTitle>{t("archiveTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-muted-foreground text-sm">{t("archiveBody")}</p>
          <ArchiveGroupButton groupId={group.id} />
        </CardContent>
      </Card>
    </div>
  );
}
