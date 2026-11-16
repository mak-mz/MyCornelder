import { ArrowLeft, Clock, MapPin, Pencil, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { mediaUrl } from "@/lib/media";
import { profilePhotoUrl } from "@/lib/photos";
import { renderMarkdown } from "@/lib/markdown";
import { can } from "@/modules/authorization/policy";
import { canManageEvent } from "@/modules/events/access";
import { getEventBySlug, getOwnRsvp } from "@/modules/events/queries";
import { RsvpButtons } from "./rsvp-buttons";

interface EventPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await requirePermission("events:view");
  const event = await getEventBySlug(slug, user.principal);
  return event ? { title: event.title } : {};
}

export default async function EventPage({ params }: EventPageProps) {
  const { slug } = await params;
  const user = await requirePermission("events:view");
  const event = await getEventBySlug(slug, user.principal);
  if (!event) notFound();

  const [t, locale, rsvp] = await Promise.all([
    getTranslations("events"),
    getLocale(),
    getOwnRsvp(event.id, user.id),
  ]);
  const going = event._count.rsvps;
  const full = event.capacity !== null && going >= event.capacity;
  const isPast = event.endsAt < new Date();
  const when = event.isAllDay
    ? `${formatDate(event.startsAt, locale)}${event.endsAt.toDateString() !== event.startsAt.toDateString() ? ` – ${formatDate(event.endsAt, locale)}` : ""}`
    : `${formatDateTime(event.startsAt, locale)} – ${formatDateTime(event.endsAt, locale)}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/events"
          className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("backToList")}
        </Link>
        {canManageEvent(user.principal, event) ? (
          <Link
            href={`/events/manage/${event.id}`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <Pencil aria-hidden="true" />
            {t("edit")}
          </Link>
        ) : null}
      </div>

      <header className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="info">{t(`kinds.${event.kind}`)}</Badge>
          {event.department ? (
            <Link href={`/departments/${event.department.slug}`}>
              <Badge>{event.department.name}</Badge>
            </Link>
          ) : null}
          {event.group ? (
            <Link href={`/pulse/communities/${event.group.slug}`}>
              <Badge variant="accent">{event.group.name}</Badge>
            </Link>
          ) : null}
          {isPast ? <Badge>{t("pastBadge")}</Badge> : null}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
        <dl className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-1.5">
            <Clock className="size-4" aria-hidden="true" />
            <dd>{when}</dd>
          </div>
          {event.locationText || event.location ? (
            <div className="flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden="true" />
              <dd>{event.locationText ?? event.location?.name}</dd>
            </div>
          ) : null}
          {event.organiser.profile ? (
            <div>
              <dt className="inline">{t("organiser")}: </dt>
              <dd className="inline">
                <Link
                  href={`/directory/${event.organiser.profile.userId}`}
                  className="hover:underline"
                >
                  {event.organiser.profile.displayName}
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div
            className="prose-a:text-primary max-w-none space-y-4 text-[15px] leading-relaxed [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc"
            dangerouslySetInnerHTML={{ __html: renderMarkdown(event.description) }}
          />
          {event.attachments.length > 0 ? (
            <section className="mt-8 space-y-3" aria-labelledby="event-gallery">
              <h2 id="event-gallery" className="text-xl font-semibold">
                {t("gallery.title")}
              </h2>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {event.attachments.map(({ asset }) => (
                  <li
                    key={asset.id}
                    className="border-border aspect-square overflow-hidden rounded-md border"
                  >
                    <a href={mediaUrl(asset.id)} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
                      <img
                        src={mediaUrl(asset.id)}
                        alt={t("gallery.photoAlt", { title: event.title })}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="space-y-6">
          {event.rsvpEnabled && !isPast && can(user.principal, "events:rsvp") ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("rsvp.title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RsvpButtons
                  eventId={event.id}
                  current={rsvp?.status ?? null}
                  full={full}
                />
              </CardContent>
            </Card>
          ) : null}

          {event.rsvpEnabled ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="text-accent size-4" aria-hidden="true" />
                  {t("attendees", { count: going })}
                  {event.capacity ? (
                    <span className="text-muted-foreground text-xs font-normal">
                      / {event.capacity}
                    </span>
                  ) : null}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {event.rsvps.length === 0 ? (
                  <p className="text-muted-foreground text-sm">{t("noAttendees")}</p>
                ) : (
                  <ul className="space-y-2">
                    {event.rsvps.map(({ user: attendee }) =>
                      attendee.profile ? (
                        <li
                          key={attendee.profile.userId}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Avatar
                            name={attendee.profile.displayName}
                            src={profilePhotoUrl(
                              attendee.profile.userId,
                              attendee.profile.photoKey,
                            )}
                            size="sm"
                          />
                          <Link
                            href={`/directory/${attendee.profile.userId}`}
                            className="hover:underline"
                          >
                            {attendee.profile.displayName}
                          </Link>
                        </li>
                      ) : null,
                    )}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
