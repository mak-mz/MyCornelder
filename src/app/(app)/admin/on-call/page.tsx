import { FileText, Pencil, PhoneCall, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { maputoToday } from "@/modules/dashboard/queries";
import { deleteRosterAction } from "@/modules/oncall/actions";
import { contactsToText } from "@/modules/oncall/contacts";
import {
  type RosterView,
  getEmergencyContacts,
  getRoster,
  listRosters,
} from "@/modules/oncall/queries";
import { toDateInput } from "@/lib/format";
import { formatWeekRange, rosterHighlights } from "@/modules/oncall/week";
import { ContactsForm } from "./contacts-form";
import { RosterForm, type RosterFormValues } from "./roster-form";

const WEEK_DAYS = 6;
const DAY_MS = 86_400_000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.onCall");
  return { title: t("title") };
}

function formValues(roster: RosterView | null, today: Date): RosterFormValues {
  if (roster) {
    return {
      id: roster.id,
      weekStart: toDateInput(roster.weekStart),
      weekEnd: toDateInput(roster.weekEnd),
      notes: roster.notes ?? "",
      media: { id: roster.mediaId, kind: roster.kind },
    };
  }
  return {
    weekStart: toDateInput(today),
    weekEnd: toDateInput(new Date(today.getTime() + WEEK_DAYS * DAY_MS)),
    notes: "",
    media: null,
  };
}

export default async function AdminOnCallPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requirePermission("oncall:manage");
  const { edit, saved } = await searchParams;
  const [t, locale, rosters, contacts, editing] = await Promise.all([
    getTranslations("admin.onCall"),
    getLocale(),
    listRosters(),
    getEmergencyContacts(),
    edit ? getRoster(edit) : Promise.resolve(null),
  ]);
  const today = maputoToday(new Date());
  const { current, upcoming } = rosterHighlights(rosters, today);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {saved === "roster" ? <Alert variant="success">{t("savedRoster")}</Alert> : null}
      {saved === "contacts" ? (
        <Alert variant="success">{t("savedContacts")}</Alert>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label={t("rosters")} className="space-y-3">
          <h2 className="text-lg font-semibold">{t("rosters")}</h2>
          {rosters.length === 0 ? (
            <EmptyState
              icon={PhoneCall}
              title={t("empty")}
              description={t("emptyHint")}
            />
          ) : (
            rosters.map((roster) => (
              <article
                key={roster.id}
                className="border-border bg-surface flex gap-4 rounded-lg border p-4"
              >
                <a
                  href={roster.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-surface-muted flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-md"
                >
                  {roster.kind === "pdf" ? (
                    <FileText className="text-accent size-8" aria-label="PDF" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded media
                    <img src={roster.url} alt="" className="size-full object-cover" />
                  )}
                </a>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">
                      {formatWeekRange(roster.weekStart, roster.weekEnd, locale)}
                    </h3>
                    {roster.id === current?.id ? (
                      <Badge variant="success">{t("current")}</Badge>
                    ) : null}
                    {roster.id === upcoming?.id ? (
                      <Badge variant="info">{t("upcoming")}</Badge>
                    ) : null}
                  </div>
                  {roster.notes ? (
                    <p className="text-muted-foreground text-xs">{roster.notes}</p>
                  ) : null}
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Link
                      href={`/admin/on-call?edit=${roster.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      <Pencil aria-hidden="true" />
                      {t("edit")}
                    </Link>
                    <form action={deleteRosterAction.bind(null, roster.id)}>
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                      >
                        <Trash2 aria-hidden="true" />
                        {t("delete")}
                      </Button>
                    </form>
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>{editing ? t("editTitle") : t("new")}</CardTitle>
            </CardHeader>
            <CardContent>
              <RosterForm values={formValues(editing, today)} />
            </CardContent>
          </Card>
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>{t("contacts")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ContactsForm text={contactsToText(contacts)} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
