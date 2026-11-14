import { Newspaper, PenSquare, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArticleCard } from "@/components/news/article-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { requirePermission } from "@/lib/auth/principal";
import { parsePageRequest } from "@/lib/pagination";
import { canAccessEditorial } from "@/modules/news/access";
import { listCategories, listPublishedArticles } from "@/modules/news/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface NewsPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("news") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const user = await requirePermission("news:view");
  const params = await searchParams;
  const [t, tCommon, categories] = await Promise.all([
    getTranslations("news"),
    getTranslations("common"),
    listCategories(),
  ]);
  const filters = {
    q: single(params.q),
    categorySlug: single(params.category),
    tagSlug: single(params.tag),
  };
  const result = await listPublishedArticles(
    user.principal,
    filters,
    parsePageRequest(params, 12),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canAccessEditorial(user.principal) ? (
            <Link
              href="/news/manage"
              className={buttonVariants({ variant: "secondary" })}
            >
              <PenSquare aria-hidden="true" />
              {t("manage")}
            </Link>
          ) : null
        }
      />

      <form
        method="get"
        role="search"
        className="grid gap-3 md:grid-cols-[1fr_auto_auto]"
      >
        <label className="relative block">
          <span className="sr-only">{tCommon("search")}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
          />
        </label>
        <label>
          <span className="sr-only">{t("category")}</span>
          <Select
            id="category"
            name="category"
            defaultValue={filters.categorySlug ?? ""}
            className="md:w-56"
          >
            <option value="">{t("allCategories")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          {tCommon("search")}
        </Button>
      </form>

      {filters.tagSlug ? (
        <p className="text-muted-foreground text-sm">
          {t("filteredByTag", { tag: filters.tagSlug })}{" "}
          <Link href="/news" className="text-primary hover:underline">
            {t("clearFilter")}
          </Link>
        </p>
      ) : null}

      {result.items.length === 0 ? (
        <EmptyState icon={Newspaper} title={t("empty")} description={t("emptyHint")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {result.items.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
