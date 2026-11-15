import { Swords } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ChallengeCard } from "@/components/play/challenge-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { requirePermission } from "@/lib/auth/principal";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  CHALLENGE_FILTERS,
  type ChallengeFilter,
  isChallengeFilter,
  listCategories,
  listChallenges,
} from "@/modules/play/queries";

type SearchParams = Record<string, string | string[] | undefined>;

const single = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("challenges") };
}

function hrefWith(filter: ChallengeFilter, category: string | undefined): string {
  const params = new URLSearchParams();
  if (filter !== "active") params.set("estado", filter);
  if (category) params.set("categoria", category);
  const query = params.toString();
  return query ? `/play/challenges?${query}` : "/play/challenges";
}

const chip = (active: boolean) =>
  cn(
    "inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-border bg-surface text-foreground hover:bg-surface-muted",
  );

export default async function ChallengesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("play:view");
  const params = await searchParams;
  const rawFilter = single(params.estado);
  const filter: ChallengeFilter = isChallengeFilter(rawFilter) ? rawFilter : "active";
  const [t, categories] = await Promise.all([getTranslations("play"), listCategories()]);
  const categorySlug = single(params.categoria);
  const category = categories.find((item) => item.slug === categorySlug);
  const result = await listChallenges(user.id, {
    filter,
    categoryId: category?.id,
    page: parsePageRequest(params, 12),
  });

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <nav aria-label={t("challenges.filterLabel")}>
          <ul className="flex flex-wrap gap-2">
            {CHALLENGE_FILTERS.map((item) => (
              <li key={item}>
                <Link
                  href={hrefWith(item, category?.slug)}
                  aria-current={item === filter ? "page" : undefined}
                  className={chip(item === filter)}
                >
                  {t(`challenges.filters.${item}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t("challenges.categoryLabel")}>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link href={hrefWith(filter, undefined)} className={chip(!category)}>
                {t("challenges.allCategories")}
              </Link>
            </li>
            {categories.map((item) => (
              <li key={item.id}>
                <Link
                  href={hrefWith(filter, item.slug)}
                  aria-current={item.id === category?.id ? "page" : undefined}
                  className={chip(item.id === category?.id)}
                >
                  {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Swords}
          title={t("challenges.empty")}
          description={t("challenges.emptyHint")}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.items.map((challenge) => (
            <ChallengeCard key={challenge.id} challenge={challenge} />
          ))}
        </div>
      )}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
