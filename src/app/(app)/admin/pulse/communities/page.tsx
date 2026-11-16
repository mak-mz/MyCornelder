import { Globe, Lock, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { RestoreGroupButton } from "@/components/pulse/admin/restore-group-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { listGroupsForAdmin } from "@/modules/pulse/groups-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulseAdmin.tabs");
  return { title: t("communities") };
}

/** All communities, archived ones included, with their administrators. */
export default async function PulseAdminCommunitiesPage() {
  await requirePermission("pulse:groups_manage");
  const [t, tc, locale, groups] = await Promise.all([
    getTranslations("pulseAdmin.communities"),
    getTranslations("pulse.communities"),
    getLocale(),
    listGroupsForAdmin(),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
        <Link
          href="/pulse/communities/new"
          className={buttonVariants({ variant: "accent", size: "sm" })}
        >
          <Plus aria-hidden="true" />
          {t("create")}
        </Link>
      </div>
      <ul className="border-border bg-surface divide-border divide-y rounded-lg border">
        {groups.map((group) => (
          <li
            key={group.id}
            aria-label={group.name}
            className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{group.name}</span>
                <Badge variant="neutral" className="gap-1">
                  {group.visibility === "PRIVATE" ? (
                    <Lock className="size-3" aria-hidden="true" />
                  ) : (
                    <Globe className="size-3" aria-hidden="true" />
                  )}
                  {group.visibility === "PRIVATE" ? tc("private") : tc("public")}
                </Badge>
                {group.archivedAt ? (
                  <Badge variant="warning">{t("archived")}</Badge>
                ) : null}
              </p>
              <p className="text-muted-foreground text-xs">
                {[
                  tc("members", { count: group.members }),
                  t("posts", { count: group.posts }),
                  group.department,
                  t("created", { date: formatDate(group.createdAt, locale) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="text-muted-foreground text-xs">
                {group.admins.length > 0
                  ? t("admins", { names: group.admins.join(", ") })
                  : t("noAdmins")}
              </p>
            </div>
            {group.archivedAt ? (
              <RestoreGroupButton groupId={group.id} />
            ) : (
              <Link
                href={`/pulse/communities/${group.slug}/manage`}
                className={buttonVariants({ variant: "secondary", size: "sm" })}
              >
                {t("manage")}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
