import {
  ArrowLeft,
  CalendarDays,
  FileText,
  Mail,
  Newspaper,
  Pencil,
  Phone,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime } from "@/lib/format";
import { profilePhotoUrl } from "@/lib/photos";
import { canManageDepartment } from "@/modules/departments/actions";
import { getDepartmentBySlug } from "@/modules/departments/queries";

interface DepartmentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: DepartmentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const department = await getDepartmentBySlug(slug);
  return { title: department?.name ?? "" };
}

export default async function DepartmentPage({ params }: DepartmentPageProps) {
  const { slug } = await params;
  await requirePermission("departments:view");
  const department = await getDepartmentBySlug(slug);
  if (!department) notFound();

  const [t, locale, canEdit] = await Promise.all([
    getTranslations("departments"),
    getLocale(),
    canManageDepartment(department.id),
  ]);
  const head = department.head?.profile ?? null;

  return (
    <div className="space-y-6">
      <Link
        href="/departments"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("backToList")}
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          {department.parent ? (
            <Link
              href={`/departments/${department.parent.slug}`}
              className="text-muted-foreground text-xs hover:underline"
            >
              {department.parent.name}
            </Link>
          ) : null}
          <h1 className="text-2xl font-semibold tracking-tight">{department.name}</h1>
          {department.description ? (
            <p className="text-muted-foreground max-w-2xl text-sm whitespace-pre-line">
              {department.description}
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <Link
            href={`/departments/${department.slug}/edit`}
            className={buttonVariants({ variant: "secondary" })}
          >
            <Pencil aria-hidden="true" />
            {t("edit")}
          </Link>
        ) : null}
      </header>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("team", { count: department.members.length })}</CardTitle>
            </CardHeader>
            <CardContent>
              {department.members.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noMembers")}</p>
              ) : (
                <ul className="divide-border divide-y">
                  {department.members.map((member) => (
                    <li key={member.userId} className="flex items-center gap-3 py-2.5">
                      <Avatar
                        name={member.displayName}
                        src={profilePhotoUrl(member.userId, member.photoKey)}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/directory/${member.userId}`}
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          {member.displayName}
                        </Link>
                        {member.jobTitle ? (
                          <p className="text-muted-foreground truncate text-xs">
                            {member.jobTitle}
                          </p>
                        ) : null}
                      </div>
                      {member.phoneExt ? (
                        <span className="text-muted-foreground text-xs">
                          Ext. {member.phoneExt}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Newspaper className="text-accent size-4" aria-hidden="true" />
                {t("news")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {department.articles.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noNews")}</p>
              ) : (
                <ul className="space-y-3">
                  {department.articles.map((article) => (
                    <li key={article.id}>
                      <Link
                        href={`/news/${article.slug}`}
                        className="font-medium hover:underline"
                      >
                        {article.title}
                      </Link>
                      <p className="text-muted-foreground line-clamp-2 text-sm">
                        {article.summary}
                      </p>
                      {article.publishedAt ? (
                        <p className="text-muted-foreground text-xs">
                          {formatDate(article.publishedAt, locale)}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("leadership")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              {head ? (
                <div className="flex items-center gap-3">
                  <Avatar
                    name={head.displayName}
                    src={profilePhotoUrl(head.userId, head.photoKey)}
                    size="md"
                  />
                  <div>
                    <Link
                      href={`/directory/${head.userId}`}
                      className="font-medium hover:underline"
                    >
                      {head.displayName}
                    </Link>
                    {head.jobTitle ? (
                      <p className="text-muted-foreground text-xs">{head.jobTitle}</p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">{t("noHead")}</p>
              )}
              <dl className="space-y-1.5">
                {department.email ? (
                  <div className="flex items-center gap-2">
                    <Mail className="text-muted-foreground size-4" aria-hidden="true" />
                    <dd>
                      <a href={`mailto:${department.email}`} className="hover:underline">
                        {department.email}
                      </a>
                    </dd>
                  </div>
                ) : null}
                {department.phoneExt ? (
                  <div className="flex items-center gap-2">
                    <Phone className="text-muted-foreground size-4" aria-hidden="true" />
                    <dd>Ext. {department.phoneExt}</dd>
                  </div>
                ) : null}
              </dl>
              {department.children.length > 0 ? (
                <div>
                  <p className="text-muted-foreground text-xs uppercase">
                    {t("subDepartments")}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {department.children.map((child) => (
                      <li key={child.slug}>
                        <Link
                          href={`/departments/${child.slug}`}
                          className="hover:underline"
                        >
                          {child.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="text-accent size-4" aria-hidden="true" />
                {t("documents")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {department.documents.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noDocuments")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {department.documents.map((document) => (
                    <li key={document.id}>
                      <Link
                        href={`/documents/${document.slug}`}
                        className="hover:underline"
                      >
                        {document.title}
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
                <CalendarDays className="text-accent size-4" aria-hidden="true" />
                {t("events")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {department.events.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("noEvents")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {department.events.map((event) => (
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
        </div>
      </div>
    </div>
  );
}
