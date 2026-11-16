import { Globe, Lock, Plus, Search, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { listVisibleGroups } from "@/modules/pulse/queries";

const MAX_QUERY_LENGTH = 80;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.communities");
  return { title: t("title") };
}

interface CommunitiesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CommunitiesPage({ searchParams }: CommunitiesPageProps) {
  const user = await requirePermission("pulse:view");
  const params = await searchParams;
  const raw = Array.isArray(params.q) ? params.q[0] : params.q;
  const query = (raw ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const [t, groups] = await Promise.all([
    getTranslations("pulse.communities"),
    listVisibleGroups(user.principal, query),
  ]);

  return (
    <section aria-labelledby="communities-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 id="communities-heading" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        {can(user.principal, "pulse:groups_create") ? (
          <Link
            href="/pulse/communities/new"
            className={buttonVariants({ variant: "primary" })}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("create")}
          </Link>
        ) : null}
      </div>

      <form role="search" className="flex gap-2" action="/pulse/communities">
        <label htmlFor="community-search" className="sr-only">
          {t("searchLabel")}
        </label>
        <Input
          id="community-search"
          name="q"
          type="search"
          defaultValue={query}
          maxLength={MAX_QUERY_LENGTH}
          placeholder={t("searchPlaceholder")}
        />
        <button type="submit" className={buttonVariants({ variant: "secondary" })}>
          <Search className="size-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("search")}</span>
        </button>
      </form>

      {groups.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={t("emptyTitle")}
          description={query ? t("emptySearch", { query }) : undefined}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {groups.map((group) => (
            <li
              key={group.id}
              className="border-border bg-surface hover:border-primary/40 relative flex flex-col gap-2 rounded-lg border p-4 transition-colors motion-reduce:transition-none"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">
                  <Link
                    href={`/pulse/communities/${group.slug}`}
                    className="after:absolute after:inset-0 hover:underline"
                  >
                    {group.name}
                  </Link>
                </h3>
                <Badge variant="neutral" className="shrink-0 gap-1">
                  {group.visibility === "PRIVATE" ? (
                    <Lock className="size-3" aria-hidden="true" />
                  ) : (
                    <Globe className="size-3" aria-hidden="true" />
                  )}
                  {group.visibility === "PRIVATE" ? t("private") : t("public")}
                </Badge>
              </div>
              {group.description ? (
                <p className="text-muted-foreground line-clamp-2 text-sm">
                  {group.description}
                </p>
              ) : null}
              <div className="text-muted-foreground mt-auto flex items-center justify-between text-xs">
                <span>{t("members", { count: group.memberCount })}</span>
                {group.membership ? (
                  <span className="text-foreground font-medium">
                    {t(`membership.${group.membership}`)}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
