import { CalendarDays, Lock, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { CommunityHeader } from "@/components/pulse/community-header";
import { Composer } from "@/components/pulse/composer";
import { PostCard, type Viewer } from "@/components/pulse/post-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { profilePhotoUrl } from "@/lib/photos";
import { can } from "@/modules/authorization/policy";
import { listCommunityEvents } from "@/modules/events/queries";
import { listFeed } from "@/modules/pulse/feed";
import { getGroupPage } from "@/modules/pulse/groups-queries";
import { localizeOne } from "@/modules/translations/service";
import { feedFilterSchema } from "@/modules/pulse/schemas";

interface CommunityPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: CommunityPageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await requirePermission("pulse:view");
  const group = await localizeOne("pulseGroup", await getGroupPage(user.principal, slug));
  return { title: group?.name ?? "" };
}

/** A community: its posts (members and public readers) and its composer. */
export default async function CommunityPage({
  params,
  searchParams,
}: CommunityPageProps) {
  const user = await requirePermission("pulse:view");
  const { slug } = await params;
  const group = await localizeOne("pulseGroup", await getGroupPage(user.principal, slug));
  if (!group) notFound();
  const query = await searchParams;
  const before = Array.isArray(query.before) ? query.before[0] : query.before;
  const filter = feedFilterSchema.parse({ before });
  const [t, feed, events] = await Promise.all([
    getTranslations("pulse.community"),
    group.abilities.canRead
      ? listFeed(user.principal, filter, { groupId: group.id })
      : Promise.resolve(null),
    group.abilities.canRead && can(user.principal, "events:view") && !filter.before
      ? listCommunityEvents(user.principal, group.id)
      : Promise.resolve([]),
  ]);
  const locale = await getLocale();
  const viewer: Viewer = {
    userId: user.id,
    displayName: user.displayName,
    photoUrl: profilePhotoUrl(user.id, user.photoKey),
    canPost: group.abilities.canPost,
    now: new Date(),
  };
  const isAdmin =
    group.membership?.role === "ADMIN" && group.membership.status === "ACTIVE";

  return (
    <div className="space-y-4">
      <CommunityHeader group={group} />

      {!feed ? (
        <EmptyState
          icon={Lock}
          title={t("privateTitle")}
          description={t("privateBody")}
        />
      ) : (
        <>
          {events.length > 0 ? (
            <section
              aria-labelledby="community-events"
              className="border-border bg-surface space-y-2 rounded-lg border p-4"
            >
              <h3 id="community-events" className="flex items-center gap-2 font-semibold">
                <CalendarDays className="text-accent size-4" aria-hidden="true" />
                {t("upcomingEvents")}
              </h3>
              <ul className="space-y-1.5 text-sm">
                {events.map((event) => (
                  <li key={event.id} className="flex flex-wrap items-baseline gap-x-2">
                    <Link
                      href={`/events/${event.slug}`}
                      className="font-medium hover:underline"
                    >
                      {event.title}
                    </Link>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(event.startsAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {group.abilities.canPost && !filter.before ? (
            <Composer
              author={{ displayName: viewer.displayName, photoUrl: viewer.photoUrl }}
              groups={[{ id: group.id, name: group.name, isAdmin }]}
              canAnnounce={isAdmin || can(user.principal, "pulse:announce")}
              fixedGroupId={group.id}
            />
          ) : null}
          {feed.pinned.length + feed.posts.length === 0 ? (
            <EmptyState
              icon={MessagesSquare}
              title={t("emptyTitle")}
              description={
                group.abilities.canPost ? t("emptyBodyMember") : t("emptyBody")
              }
            />
          ) : (
            <div className="space-y-4">
              {[...feed.pinned, ...feed.posts].map((post) => (
                <PostCard key={post.id} post={post} viewer={viewer} />
              ))}
            </div>
          )}
          {feed.nextBefore ? (
            <div className="flex justify-center">
              <Link
                href={`/pulse/communities/${group.slug}?before=${feed.nextBefore}`}
                className={buttonVariants({ variant: "secondary" })}
              >
                {t("older")}
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
