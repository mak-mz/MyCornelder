import { ArrowLeft, Download, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/format";
import { canManageDocuments, canViewAccessLog } from "@/modules/documents/access";
import { getDocumentBySlug, listAccessLog } from "@/modules/documents/queries";
import { AcknowledgeButton } from "./acknowledge-button";

interface DocumentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: DocumentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const user = await requirePermission("documents:view");
  const document = await getDocumentBySlug(slug, user.principal);
  return { title: document?.title ?? "" };
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const { slug } = await params;
  const user = await requirePermission("documents:view");
  const document = await getDocumentBySlug(slug, user.principal);
  if (!document) notFound();

  const [t, locale] = await Promise.all([getTranslations("documents"), getLocale()]);
  const latest = document.versions[0];
  const acknowledgement = document.acknowledgements[0];
  const showLog = document.isSensitive && canViewAccessLog(user.principal);
  const accessLog = showLog ? await listAccessLog(document.id) : [];

  const facts: { label: string; value: string }[] = [
    { label: t("fields.owner"), value: document.owner.profile?.displayName ?? "—" },
    ...(document.folder
      ? [{ label: t("fields.folder"), value: document.folder.name }]
      : []),
    ...(document.department
      ? [{ label: t("fields.department"), value: document.department.name }]
      : []),
    ...(document.effectiveDate
      ? [
          {
            label: t("fields.effectiveDate"),
            value: formatDate(document.effectiveDate, locale),
          },
        ]
      : []),
    ...(document.reviewDate
      ? [
          {
            label: t("fields.reviewDate"),
            value: formatDate(document.reviewDate, locale),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/documents"
          className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("backToList")}
        </Link>
        {canManageDocuments(user.principal) ? (
          <Link
            href={`/documents/${document.slug}/edit`}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            <Pencil aria-hidden="true" />
            {t("edit")}
          </Link>
        ) : null}
      </div>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {document.requiresAcknowledge ? (
              <Badge variant="warning">{t("badges.acknowledge")}</Badge>
            ) : null}
            {document.isSensitive ? (
              <Badge variant="danger">{t("badges.sensitive")}</Badge>
            ) : null}
            {document.archivedAt ? <Badge>{t("badges.archived")}</Badge> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{document.title}</h1>
          {document.description ? (
            <p className="text-muted-foreground max-w-2xl text-sm whitespace-pre-line">
              {document.description}
            </p>
          ) : null}
        </div>
        {latest ? (
          <a href={`/documents/${document.slug}/download`} className={buttonVariants()}>
            <Download aria-hidden="true" />
            {t("download", { version: latest.versionNumber })}
          </a>
        ) : null}
      </header>

      {document.requiresAcknowledge && latest ? (
        <AcknowledgeButton
          documentId={document.id}
          slug={document.slug}
          acknowledged={Boolean(acknowledgement)}
          outdated={Boolean(
            acknowledgement && acknowledgement.versionNumber < latest.versionNumber,
          )}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{t("versions")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="divide-border divide-y">
              {document.versions.map((version) => (
                <li
                  key={version.versionNumber}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm"
                >
                  <span className="font-semibold">v{version.versionNumber}</span>
                  <span className="min-w-0 flex-1 truncate">{version.fileName}</span>
                  <span className="text-muted-foreground">
                    {formatFileSize(version.sizeBytes)}
                  </span>
                  <span className="text-muted-foreground">
                    {formatDateTime(version.createdAt, locale)}
                    {version.uploadedBy.profile?.displayName
                      ? ` · ${version.uploadedBy.profile.displayName}`
                      : ""}
                  </span>
                  <a
                    href={`/documents/${document.slug}/download?v=${version.versionNumber}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    <Download aria-hidden="true" />
                    {t("downloadVersion")}
                  </a>
                  {version.changeNote ? (
                    <p className="text-muted-foreground w-full text-xs">
                      {version.changeNote}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3">
                {facts.map((fact) => (
                  <div key={fact.label}>
                    <dt className="text-muted-foreground text-xs uppercase">
                      {fact.label}
                    </dt>
                    <dd className="text-sm">{fact.value}</dd>
                  </div>
                ))}
                {document.requiresAcknowledge ? (
                  <div>
                    <dt className="text-muted-foreground text-xs uppercase">
                      {t("fields.acknowledgements")}
                    </dt>
                    <dd className="text-sm">{document._count.acknowledgements}</dd>
                  </div>
                ) : null}
              </dl>
              {document.tags.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {document.tags.map(({ tag }) => (
                    <li key={tag.slug}>
                      <Badge>{tag.name}</Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          {showLog ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("accessLog")}</CardTitle>
              </CardHeader>
              <CardContent>
                {accessLog.length === 0 ? (
                  <p className="text-muted-foreground text-sm">{t("noAccessLog")}</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {accessLog.map((entry) => (
                      <li key={entry.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          {entry.user.profile?.displayName ?? entry.user.email}
                        </span>
                        <span className="text-muted-foreground whitespace-nowrap">
                          {formatDateTime(entry.createdAt, locale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
