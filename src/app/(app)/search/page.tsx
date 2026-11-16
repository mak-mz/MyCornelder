import {
  CalendarDays,
  FileText,
  MessagesSquare,
  Newspaper,
  Search,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import {
  SEARCH_MIN_LENGTH,
  type SearchHit,
  globalSearch,
} from "@/modules/search/queries";

const ICONS = {
  news: Newspaper,
  document: FileText,
  person: UserRound,
  event: CalendarDays,
  post: MessagesSquare,
  community: UsersRound,
};
const ORDER: SearchHit["kind"][] = [
  "news",
  "post",
  "community",
  "document",
  "person",
  "event",
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("search");
  return { title: t("title") };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const [t, locale, hits] = await Promise.all([
    getTranslations("search"),
    getLocale(),
    globalSearch(user.principal, q),
  ]);
  const grouped = ORDER.map((kind) => ({
    kind,
    hits: hits.filter((hit) => hit.kind === kind),
  })).filter((group) => group.hits.length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("title")} />
      <form method="get" role="search" className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">{t("label")}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            className="pl-9"
            placeholder={t("placeholder")}
          />
        </label>
        <Button type="submit">{t("submit")}</Button>
      </form>

      {q.length < SEARCH_MIN_LENGTH ? (
        <p className="text-muted-foreground text-sm">
          {t("tooShort", { min: SEARCH_MIN_LENGTH })}
        </p>
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t("empty", { q })}
          description={t("emptyHint")}
        />
      ) : (
        <div className="space-y-6" aria-live="polite">
          <p className="text-muted-foreground text-sm">
            {t("count", { count: hits.length, q })}
          </p>
          {grouped.map(({ kind, hits: group }) => {
            const Icon = ICONS[kind];
            return (
              <section
                key={kind}
                aria-labelledby={`results-${kind}`}
                className="space-y-2"
              >
                <h2
                  id={`results-${kind}`}
                  className="flex items-center gap-2 text-base font-semibold"
                >
                  <Icon className="text-accent size-4" aria-hidden="true" />
                  {t(`kinds.${kind}`)}
                </h2>
                <ul className="border-border bg-surface divide-border divide-y rounded-lg border">
                  {group.map((hit) => (
                    <li key={`${hit.kind}-${hit.id}`} className="px-4 py-3">
                      <Link href={hit.href} className="font-medium hover:underline">
                        {hit.title}
                      </Link>
                      {hit.subtitle ? (
                        <p className="text-muted-foreground line-clamp-2 text-sm">
                          {hit.subtitle}
                        </p>
                      ) : null}
                      {hit.date ? (
                        <p className="text-muted-foreground mt-0.5 text-xs">
                          {formatDate(hit.date, locale)}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
