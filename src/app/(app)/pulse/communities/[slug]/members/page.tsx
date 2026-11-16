import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CommunityHeader } from "@/components/pulse/community-header";
import { MemberList } from "@/components/pulse/member-list";
import { requirePermission } from "@/lib/auth/principal";
import { getGroupPage, listGroupMembers } from "@/modules/pulse/groups-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.community");
  return { title: t("tabs.members") };
}

/** Member directory of a community; administrators also see invitations. */
export default async function CommunityMembersPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await requirePermission("pulse:view");
  const { slug } = await params;
  const group = await getGroupPage(user.principal, slug);
  if (!group) notFound();
  const members = await listGroupMembers(group.id, group.abilities.canManage);
  return (
    <div className="space-y-4">
      <CommunityHeader group={group} />
      <MemberList
        groupId={group.id}
        members={members}
        viewerId={user.id}
        canManage={group.abilities.canManage}
      />
    </div>
  );
}
