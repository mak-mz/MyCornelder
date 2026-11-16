import {
  ArrowLeft,
  Award,
  Cake,
  MessagesSquare,
  PartyPopper,
  Pencil,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate } from "@/lib/format";
import { listCongratulationsFor } from "@/modules/congratulations/queries";
import { can } from "@/modules/authorization/policy";
import { positionsHeldBy } from "@/modules/departments/position-holders";
import { getPositionHolderIds } from "@/modules/departments/positions";
import { getEmployeeDetail } from "@/modules/directory/queries";
import { listRecentPostsByAuthor } from "@/modules/pulse/queries";
import { listRecognitionReceived } from "@/modules/recognition/queries";

interface ProfilePageProps {
  params: Promise<{ userId: string }>;
}

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { userId } = await params;
  const viewer = await requirePermission("directory:view");
  const employee = await getEmployeeDetail(userId, viewer.principal);
  return { title: employee?.displayName ?? "" };
}

function birthdayLabel(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "pt-PT", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}

export default async function EmployeeProfilePage({ params }: ProfilePageProps) {
  const { userId } = await params;
  const viewer = await requirePermission("directory:view");
  const employee = await getEmployeeDetail(userId, viewer.principal);
  if (!employee) notFound();

  const [locale, t, tc, tPositions, holders, congratulations, recentPosts, recognition] =
    await Promise.all([
      getLocale(),
      getTranslations("directory"),
      getTranslations("congratulations"),
      getTranslations("departments.organogram.positions"),
      getPositionHolderIds(),
      listCongratulationsFor(employee.userId),
      listRecentPostsByAuthor(viewer.principal, employee.userId),
      can(viewer.principal, "recognition:view")
        ? listRecognitionReceived(employee.userId)
        : Promise.resolve([]),
    ]);
  const isSelf = viewer.id === employee.userId;
  // Everything this person leads: positions first, then departments.
  const roles = [
    ...positionsHeldBy(holders, employee.userId).map((position) => ({
      key: position,
      label: tPositions(position),
      href: "/departments",
    })),
    ...employee.leads.map((department) => ({
      key: department.slug,
      label: department.name,
      href: `/departments/${department.slug}`,
    })),
  ];

  const facts: { label: string; value: string }[] = [
    { label: t("fields.email"), value: employee.email },
    ...(employee.phoneExt
      ? [{ label: t("fields.extension"), value: employee.phoneExt }]
      : []),
    ...(employee.mobilePhone
      ? [{ label: t("fields.mobile"), value: employee.mobilePhone }]
      : []),
    ...(employee.location
      ? [{ label: t("fields.location"), value: employee.location.name }]
      : []),
    ...(employee.hireDate
      ? [{ label: t("fields.hireDate"), value: formatDate(employee.hireDate, locale) }]
      : []),
    ...(employee.birthDate
      ? [
          {
            label: t("fields.birthday"),
            value: birthdayLabel(employee.birthDate, locale),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/directory"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToDirectory")}
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={employee.displayName} src={employee.photoUrl} size="2xl" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {employee.displayName}
            </h1>
            {employee.jobTitle ? (
              <p className="text-muted-foreground">{employee.jobTitle}</p>
            ) : null}
            {employee.department ? (
              <Link
                href={`/departments/${employee.department.slug}`}
                className="mt-1 inline-block"
              >
                <Badge variant="info">{employee.department.name}</Badge>
              </Link>
            ) : null}
            {roles.length > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-muted-foreground text-xs">{t("leads")}</span>
                {roles.map((role) => (
                  <Link key={role.key} href={role.href}>
                    <Badge variant="neutral">{role.label}</Badge>
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        {isSelf ? (
          <Link href="/profile" className={buttonVariants({ variant: "secondary" })}>
            <Pencil aria-hidden="true" />
            {t("editOwnProfile")}
          </Link>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("contact")}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-muted-foreground text-xs uppercase">
                    {fact.label}
                  </dt>
                  <dd className="text-sm">{fact.value}</dd>
                </div>
              ))}
            </dl>
            {employee.bio ? (
              <p className="mt-5 text-sm whitespace-pre-line">{employee.bio}</p>
            ) : null}
            {employee.skills.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={t("fields.skills")}>
                {employee.skills.map((skill) => (
                  <li key={skill}>
                    <Badge>{skill}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
            {employee.interests.length > 0 ? (
              <div className="mt-4">
                <p className="text-muted-foreground text-xs uppercase">
                  {t("fields.interests")}
                </p>
                <ul
                  className="mt-1.5 flex flex-wrap gap-1.5"
                  aria-label={t("fields.interests")}
                >
                  {employee.interests.map((interest) => (
                    <li key={interest}>
                      <Badge variant="info">{interest}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("reportingLine")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <p className="text-muted-foreground text-xs uppercase">
                {t("fields.manager")}
              </p>
              {employee.manager ? (
                <Link
                  href={`/directory/${employee.manager.userId}`}
                  className="hover:underline"
                >
                  {employee.manager.displayName}
                </Link>
              ) : (
                <p className="text-muted-foreground">—</p>
              )}
            </div>
            <div>
              <p className="text-muted-foreground text-xs uppercase">
                {t("fields.reports")}
              </p>
              {employee.reports.length === 0 ? (
                <p className="text-muted-foreground">—</p>
              ) : (
                <ul className="space-y-1">
                  {employee.reports.map((report) => (
                    <li key={report.userId}>
                      <Link
                        href={`/directory/${report.userId}`}
                        className="hover:underline"
                      >
                        {report.displayName}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessagesSquare className="text-accent size-4" aria-hidden="true" />
              {t("recentPosts")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentPosts.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noPosts")}</p>
            ) : (
              <ul className="space-y-3">
                {recentPosts.map((post) => (
                  <li key={post.id}>
                    <Link href={`/pulse/posts/${post.id}`} className="group block">
                      <p className="line-clamp-2 text-sm group-hover:underline">
                        {post.excerpt}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {formatDate(post.createdAt, locale)}
                        {post.groupName ? ` · ${post.groupName}` : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="text-accent size-4" aria-hidden="true" />
              {t("recognitionReceived")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recognition.length === 0 ? (
              <p className="text-muted-foreground text-sm">{t("noRecognition")}</p>
            ) : (
              <ul className="space-y-3">
                {recognition.map((item) => (
                  <li key={item.id} className="text-sm">
                    <p className="font-medium">{item.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {[
                        item.author.profile?.displayName,
                        item.publishedAt ? formatDate(item.publishedAt, locale) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card id="parabens" className="scroll-mt-24">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <PartyPopper className="text-accent size-4" aria-hidden="true" />
            {tc("received", { count: congratulations.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {congratulations.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {isSelf ? tc("noneYours") : tc("none", { name: employee.displayName })}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {congratulations.map((entry) => (
                <li
                  key={entry.id}
                  className="border-border bg-surface-muted/50 flex gap-3 rounded-lg border p-3"
                >
                  <Link href={`/directory/${entry.author.userId}`} className="shrink-0">
                    <Avatar
                      name={entry.author.displayName}
                      src={entry.author.photoUrl}
                      size="md"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <Link
                        href={`/directory/${entry.author.userId}`}
                        className="font-medium hover:underline"
                      >
                        {entry.author.displayName}
                      </Link>
                      <Badge variant={entry.occasion === "BIRTHDAY" ? "warning" : "info"}>
                        {entry.occasion === "BIRTHDAY" ? (
                          <Cake className="size-3" aria-hidden="true" />
                        ) : (
                          <PartyPopper className="size-3" aria-hidden="true" />
                        )}
                        {tc(
                          entry.occasion === "BIRTHDAY"
                            ? "occasion.birthday"
                            : "occasion.anniversary",
                          {
                            year: String(entry.year),
                          },
                        )}
                      </Badge>
                    </div>
                    <p className="text-sm whitespace-pre-line">{entry.message}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatDate(entry.createdAt, locale)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
