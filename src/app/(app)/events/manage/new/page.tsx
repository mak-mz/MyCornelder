import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { ROLES } from "@/modules/authorization/permissions";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import {
  canAccessEventManagement,
  manageableEventDepartmentIds,
} from "@/modules/events/access";
import { listCommunityOptions } from "@/modules/events/queries";
import { EventForm } from "../event-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("events");
  return { title: t("newEvent") };
}

export default async function NewEventPage() {
  const user = await requireUser();
  if (!canAccessEventManagement(user.principal)) forbidden();
  const [t, departments, locations, communities] = await Promise.all([
    getTranslations("events"),
    listDepartmentOptions(),
    listLocationOptions(),
    listCommunityOptions(),
  ]);
  const restricted = manageableEventDepartmentIds(user.principal);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("newEvent")} description={t("newEventDescription")} />
      <EventForm
        values={{
          title: "",
          description: "",
          kind: "MEETING",
          startsAt: "",
          endsAt: "",
          isAllDay: false,
          locationText: "",
          locationId: null,
          departmentId: restricted?.[0] ?? null,
          rsvpEnabled: true,
          capacity: "",
          audience: { mode: "all", departmentIds: [], locationIds: [], roleKeys: [] },
        }}
        departments={departments}
        communities={communities}
        locations={locations}
        roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
        restrictedDepartmentIds={restricted}
      />
    </div>
  );
}
