import { Lightbulb, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { IdeaStatusBadge } from "@/components/pulse/idea-status-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { can } from "@/modules/authorization/policy";
import { IDEA_STATUSES } from "@/modules/ideas/access";
import { countIdeasAwaitingReview, listIdeas } from "@/modules/ideas/queries";
import { ideaFilterSchema } from "@/modules/ideas/schemas";

interface IdeasPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const CHIP =
  "border-border aria-[current]:bg-primary aria-[current]:text-primary-foreground rounded-full border px-2.5 py-1";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.ideas");
  return { title: t("title") };
}

/** Ideas: outcomes shared with everyone, one's own ideas, and the review queue. */
export default async function IdeasPage({ searchParams }: IdeasPageProps) {
  const user = await requirePermission("ideas:submit");
  const params = await searchParams;
  const isReviewer = can(user.principal, "ideas:review");
  const filter = ideaFilterSchema.parse({
    view: single(params.view),
    status: single(params.status),
  });
  const view = filter.view === "review" && !isReviewer ? "public" : filter.view;
  const [t, locale, ideas, awaiting] = await Promise.all([
    getTranslations("pulse.ideas"),
    getLocale(),
    listIdeas(user.principal, { ...filter, view }),
    isReviewer ? countIdeasAwaitingReview() : Promise.resolve(0),
  ]);
  const views = [
    { key: "public", label: t("views.public") },
    { key: "mine", label: t("views.mine") },
    ...(isReviewer ? [{ key: "review", label: t("views.review") }] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
          <p className="text-muted-foreground text-sm">{t("description")}</p>
        </div>
        <Link href="/pulse/ideas/new" className={buttonVariants({ variant: "accent" })}>
          <Plus aria-hidden="true" />
          {t("new")}
        </Link>
      </div>

      <nav aria-label={t("views.label")} className="flex flex-wrap gap-2">
        {views.map((item) => (
          <Link
            key={item.key}
            href={
              item.key === "public" ? "/pulse/ideas" : `/pulse/ideas?view=${item.key}`
            }
            aria-current={view === item.key ? "page" : undefined}
            className={buttonVariants({
              variant: view === item.key ? "primary" : "secondary",
              size: "sm",
            })}
          >
            {item.label}
            {item.key === "review" && awaiting > 0 ? (
              <Badge variant="gold">{awaiting}</Badge>
            ) : null}
          </Link>
        ))}
      </nav>

      {view === "review" ? (
        <nav aria-label={t("filterStatus")} className="flex flex-wrap gap-1.5 text-xs">
          <Link
            href="/pulse/ideas?view=review"
            aria-current={!filter.status ? "true" : undefined}
            className={CHIP}
          >
            {t("allStatuses")}
          </Link>
          {IDEA_STATUSES.map((status) => (
            <Link
              key={status}
              href={`/pulse/ideas?view=review&status=${status}`}
              aria-current={filter.status === status ? "true" : undefined}
              className={CHIP}
            >
              {t(`status.${status}`)}
            </Link>
          ))}
        </nav>
      ) : null}

      {ideas.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title={t(`empty.${view}`)}
          description={t("emptyHint")}
        />
      ) : (
        <ul className="border-border bg-surface divide-border divide-y rounded-lg border">
          {ideas.map((idea) => (
            <li key={idea.id}>
              <Link
                href={`/pulse/ideas/${idea.id}`}
                className="hover:bg-surface-muted/60 flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium">{idea.title}</p>
                  <p className="text-muted-foreground text-xs">
                    {[
                      idea.reference,
                      t(`categories.${idea.category}`),
                      idea.isAnonymous
                        ? t("anonymous")
                        : (idea.author?.profile?.displayName ?? null),
                      formatDate(idea.createdAt, locale),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <IdeaStatusBadge status={idea.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
