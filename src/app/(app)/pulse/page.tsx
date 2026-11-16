import { MessagesSquare, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Composer } from "@/components/pulse/composer";
import { PostCard, type Viewer } from "@/components/pulse/post-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requirePermission } from "@/lib/auth/principal";
import { profilePhotoUrl } from "@/lib/photos";
import { can } from "@/modules/authorization/policy";
import { SEARCH_MAX_LENGTH } from "@/modules/pulse/constants";
import { listFeed, listPostableGroups } from "@/modules/pulse/feed";
import { type FeedFilter, feedFilterSchema } from "@/modules/pulse/schemas";

// The layout's "%s · CdM Pulse" template only applies to child routes,
// so the section home names itself.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse");
  return { title: t("name") };
}

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const FILTER_KINDS = ["ANNOUNCEMENT", "QUESTION", "POST"] as const;

function olderHref(filter: FeedFilter, before: string): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.kind) params.set("kind", filter.kind);
  params.set("before", before);
  return `/pulse?${params.toString()}`;
}

export default async function PulseHomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requirePermission("pulse:view");
  const params = await searchParams;
  const filter = feedFilterSchema.parse({
    q: single(params.q),
    kind: single(params.kind),
    before: single(params.before),
  });
  const canPost = can(user.principal, "pulse:post");
  const [t, feed, groups] = await Promise.all([
    getTranslations("pulse.feed"),
    listFeed(user.principal, filter),
    canPost ? listPostableGroups(user.principal) : Promise.resolve([]),
  ]);
  const viewer: Viewer = {
    userId: user.id,
    displayName: user.displayName,
    photoUrl: profilePhotoUrl(user.id, user.photoKey),
    now: new Date(),
    canPost,
  };
  const filtered = Boolean(filter.q || filter.kind);
  const nothing = feed.pinned.length === 0 && feed.posts.length === 0;

  return (
    <section aria-labelledby="pulse-feed-heading" className="space-y-4">
      <h2 id="pulse-feed-heading" className="sr-only">
        {t("title")}
      </h2>

      {canPost && !filter.before ? (
        <Composer
          author={{ displayName: viewer.displayName, photoUrl: viewer.photoUrl }}
          groups={groups}
          canAnnounce={can(user.principal, "pulse:announce")}
        />
      ) : null}

      <form role="search" action="/pulse" className="flex flex-wrap gap-2">
        <label htmlFor="pulse-search" className="sr-only">
          {t("searchLabel")}
        </label>
        <div className="min-w-0 flex-1 basis-48">
          <Input
            id="pulse-search"
            name="q"
            type="search"
            defaultValue={filter.q}
            maxLength={SEARCH_MAX_LENGTH}
            placeholder={t("searchPlaceholder")}
          />
        </div>
        <label htmlFor="pulse-kind" className="sr-only">
          {t("kindLabel")}
        </label>
        <div className="w-40">
          <Select id="pulse-kind" name="kind" defaultValue={filter.kind ?? ""}>
            <option value="">{t("allKinds")}</option>
            {FILTER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </div>
        <button type="submit" className={buttonVariants({ variant: "secondary" })}>
          <Search className="size-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("search")}</span>
        </button>
        {filtered ? (
          <Link href="/pulse" className={buttonVariants({ variant: "ghost" })}>
            {t("clear")}
          </Link>
        ) : null}
      </form>

      {nothing ? (
        <EmptyState
          icon={MessagesSquare}
          title={filtered ? t("noResults") : t("emptyTitle")}
          description={filtered ? undefined : t("emptyBody")}
        />
      ) : (
        <div className="space-y-4">
          {feed.pinned.map((post) => (
            <PostCard key={post.id} post={post} viewer={viewer} />
          ))}
          {feed.posts.map((post) => (
            <PostCard key={post.id} post={post} viewer={viewer} />
          ))}
        </div>
      )}

      {feed.nextBefore ? (
        <div className="flex justify-center">
          <Link
            href={olderHref(filter, feed.nextBefore)}
            className={buttonVariants({ variant: "secondary" })}
          >
            {t("older")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}
