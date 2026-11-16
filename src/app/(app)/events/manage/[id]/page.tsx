import { TranslationPanel } from "@/components/translations/translation-panel";
import { Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArticleStatusBadge } from "@/components/news/article-status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { toDateTimeLocalValue } from "@/lib/format";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import { canManageEvent, manageableEventDepartmentIds } from "@/modules/events/access";
import { deleteEventAction, setEventStatusFormAction } from "@/modules/events/actions";
import { getEventForEdit, listCommunityOptions } from "@/modules/events/queries";
import { audienceSelectionFromRows } from "@/modules/news/audience";
import { EventForm } from "../event-form";
import { AttendanceList } from "./attendance-list";
import { GalleryManager } from "./gallery-manager";

interface EditEventPageProps {
  params: Promise<{ id: string }>;
}

type EventStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

const NEXT_STATUSES: Record<string, EventStatus[]> = {
  DRAFT: ["PUBLISHED"],
  IN_REVIEW: ["PUBLISHED"],
  SCHEDULED: ["PUBLISHED"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: ["DRAFT"],
};

export async function generateMetadata({
  params,
}: EditEventPageProps): Promise<Metadata> {
  const { id } = await params;
  const event = await getEventForEdit(id);
  return { title: event?.title ?? "" };
}

export default async function EditEventPage({ params }: EditEventPageProps) {
  const { id } = await params;
  const user = await requireUser();
  const event = await getEventForEdit(id);
  if (!event) notFound();
  if (!canManageEvent(user.principal, event)) forbidden();

  const [t, departments, locations, communities] = await Promise.all([
    getTranslations("events"),
    listDepartmentOptions(),
    listLocationOptions(),
    listCommunityOptions(),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title={event.title}
        eyebrow={<ArticleStatusBadge status={event.status} />}
        actions={
          event.status === "PUBLISHED" ? (
            <Link
              href={`/events/${event.slug}`}
              className={buttonVariants({ variant: "secondary" })}
            >
              <Eye aria-hidden="true" />
              {t("viewPublished")}
            </Link>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <EventForm
          values={{
            id: event.id,
            title: event.title,
            description: event.description,
            kind: event.kind,
            startsAt: toDateTimeLocalValue(event.startsAt),
            endsAt: toDateTimeLocalValue(event.endsAt),
            isAllDay: event.isAllDay,
            locationText: event.locationText ?? "",
            locationId: event.locationId,
            departmentId: event.departmentId,
            groupId: event.groupId,
            rsvpEnabled: event.rsvpEnabled,
            capacity: event.capacity?.toString() ?? "",
            audience: audienceSelectionFromRows(event.audiences),
          }}
          departments={departments}
          communities={communities}
          locations={locations}
          roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
          restrictedDepartmentIds={manageableEventDepartmentIds(user.principal)}
        />
        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("workflow")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-muted-foreground text-xs">
                {t("goingCount", { count: event._count.rsvps })}
              </p>
              <div className="flex flex-wrap gap-2">
                {(NEXT_STATUSES[event.status] ?? []).map((status) => (
                  <form key={status} action={setEventStatusFormAction}>
                    <input type="hidden" name="eventId" value={event.id} />
                    <input type="hidden" name="status" value={status} />
                    <Button
                      type="submit"
                      variant={status === "PUBLISHED" ? "primary" : "secondary"}
                    >
                      {t(`transitions.${status}`)}
                    </Button>
                  </form>
                ))}
                <form action={deleteEventAction.bind(null, event.id)}>
                  <Button type="submit" variant="ghost" className="text-danger">
                    {t("delete")}
                  </Button>
                </form>
              </div>
            </CardContent>
          </Card>
          {event.rsvpEnabled ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("attendance.title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <AttendanceList
                  eventId={event.id}
                  canConfirm={event.startsAt <= new Date()}
                  attendees={event.rsvps.map((rsvp) => ({
                    userId: rsvp.user.id,
                    displayName: rsvp.user.profile?.displayName ?? "—",
                    attended: rsvp.attendedAt !== null,
                  }))}
                />
              </CardContent>
            </Card>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>{t("gallery.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <GalleryManager
                eventId={event.id}
                photos={event.attachments.map((item) => ({ id: item.asset.id }))}
              />
            </CardContent>
          </Card>
        </aside>
      </div>
      <TranslationPanel type="event" id={event.id} />
    </div>
  );
}
