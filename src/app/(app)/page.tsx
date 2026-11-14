import {
  Award,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  Link2,
  Newspaper,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CampaignPopup } from "@/components/campaigns/campaign-popup";
import { BirthdayCelebration } from "@/components/dashboard/birthday-celebration";
import { ArticleCard } from "@/components/news/article-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { listRunningCampaigns } from "@/modules/campaigns/queries";
import { getDashboardData } from "@/modules/dashboard/queries";
import { getBirthdaySettings } from "@/modules/settings/service";

export default async function DashboardPage() {
  const user = await requireUser();
  const [data, t, locale, campaigns, birthdayFrequency] = await Promise.all([
    getDashboardData(user),
    getTranslations("dashboard"),
    getLocale(),
    listRunningCampaigns(),
    getBirthdaySettings(),
  ]);
  const pendingCount = data.pendingReads.length + data.pendingAcks.length;

  return (
    <div className="space-y-8">
      <CampaignPopup
        campaigns={campaigns.map((campaign) => ({
          id: campaign.id,
          version: campaign.version,
          title: campaign.title,
          body: campaign.body,
          media: campaign.media
            ? { url: campaign.media.url, kind: campaign.media.kind }
            : null,
          ctaLabel: campaign.ctaLabel,
          ctaUrl: campaign.ctaUrl,
          frequency: campaign.frequency,
        }))}
      />
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("greeting", { name: user.firstName })}
        </h1>
        <p className="text-muted-foreground text-sm">{t("subtitle")}</p>
        {user.department ? (
          <div className="mt-2">
            <Link href={`/departments/${user.department.slug}`}>
              <Badge variant="info">{user.department.name}</Badge>
            </Link>
          </div>
        ) : null}
      </header>

      <BirthdayCelebration
        people={data.birthdaysToday.map((person) => ({
          userId: person.userId,
          displayName: person.displayName,
          jobTitle: person.jobTitle,
          photoUrl: person.photoUrl,
        }))}
        frequency={birthdayFrequency}
        viewerId={user.id}
      />

      <section aria-labelledby="pending-heading">
        <Card className={pendingCount > 0 ? "border-warning/40" : undefined}>
          <CardHeader>
            <CardTitle id="pending-heading" className="flex items-center gap-2">
              <ShieldAlert
                className={
                  pendingCount > 0 ? "text-warning size-4" : "text-success size-4"
                }
                aria-hidden="true"
              />
              {t("pendingActions")}
              {pendingCount > 0 ? <Badge variant="warning">{pendingCount}</Badge> : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {pendingCount === 0 ? (
              <p className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="text-success size-4" aria-hidden="true" />
                {t("noPendingActions")}
              </p>
            ) : (
              <ul className="divide-border divide-y text-sm">
                {data.pendingReads.map((article) => (
                  <li
                    key={article.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <Link
                      href={`/news/${article.slug}`}
                      className="font-medium hover:underline"
                    >
                      {article.title}
                    </Link>
                    <Badge variant="warning">{t("pendingRead")}</Badge>
                  </li>
                ))}
                {data.pendingAcks.map((document) => (
                  <li
                    key={document.id}
                    className="flex items-center justify-between gap-3 py-2"
                  >
                    <Link
                      href={`/documents/${document.slug}`}
                      className="font-medium hover:underline"
                    >
                      {document.title}
                    </Link>
                    <Badge variant="warning">{t("pendingAcknowledge")}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="news-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="news-heading" className="flex items-center gap-2 text-lg font-semibold">
            <Newspaper className="text-accent size-5" aria-hidden="true" />
            {t("featuredNews")}
          </h2>
          <Link href="/news" className="text-primary text-sm hover:underline">
            {t("allNews")}
          </Link>
        </div>
        {data.featured.length + data.latest.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("noNews")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.featured.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
            {data.latest.map((article) => (
              <ArticleCard key={article.id} article={article} variant="compact" />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="text-accent size-4" aria-hidden="true" />
              {t("upcomingEvents")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.events.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noEvents")}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {data.events.map((event) => (
                  <li key={event.id}>
                    <Link
                      href={`/events/${event.slug}`}
                      className="font-medium hover:underline"
                    >
                      {event.title}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(event.startsAt, locale)}
                      {event.locationText ? ` · ${event.locationText}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="text-accent size-4" aria-hidden="true" />
              {t("quickLinks")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.services.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noServices")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.services.map((service) => (
                  <li key={service.id}>
                    <a
                      href={service.url}
                      target={service.isExternal ? "_blank" : undefined}
                      rel={service.isExternal ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1.5 hover:underline"
                    >
                      {service.title}
                      {service.isExternal ? (
                        <ExternalLink
                          className="text-muted-foreground size-3.5"
                          aria-hidden="true"
                        />
                      ) : null}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="text-accent size-4" aria-hidden="true" />
              {t("recentDocuments")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentDocuments.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noDocuments")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {data.recentDocuments.map((document) => (
                  <li key={document.id}>
                    <Link
                      href={`/documents/${document.slug}`}
                      className="font-medium hover:underline"
                    >
                      {document.title}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {formatDate(document.updatedAt, locale)}
                      {document.folder ? ` · ${document.folder.name}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {user.department ? (
          <Card>
            <CardHeader>
              <CardTitle>
                {t("departmentUpdates", { department: user.department.name })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.departmentArticles.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noDepartmentNews")}</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {data.departmentArticles.map((article) => (
                    <li key={article.id}>
                      <Link
                        href={`/news/${article.slug}`}
                        className="font-medium hover:underline"
                      >
                        {article.title}
                      </Link>
                      <p className="text-muted-foreground line-clamp-2 text-xs">
                        {article.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="text-gold size-4" aria-hidden="true" />
              {t("celebrations")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.celebrations.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noCelebrations")}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {data.celebrations.map((entry) => (
                  <li
                    key={`${entry.kind}-${entry.userId}`}
                    className="flex items-center gap-3"
                  >
                    <Avatar name={entry.displayName} src={entry.photoUrl} size="md" />
                    <div className="min-w-0">
                      <Link
                        href={`/directory/${entry.userId}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {entry.displayName}
                      </Link>
                      <span className="text-muted-foreground text-xs">
                        {entry.kind === "birthday"
                          ? t("birthdayOn", { date: formatDate(entry.date, locale) })
                          : t("anniversaryOn", {
                              years: entry.years ?? 0,
                              date: formatDate(entry.date, locale),
                            })}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
