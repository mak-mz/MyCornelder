import { FileText, FolderOpen, Search, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/principal";
import { formatDate, formatFileSize } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { listDepartmentOptions } from "@/modules/directory/queries";
import { canManageDocuments, canUploadDocuments } from "@/modules/documents/access";
import { listDocuments, listFolders } from "@/modules/documents/queries";

type SearchParams = Record<string, string | string[] | undefined>;

interface DocumentsPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("documents") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

export default async function DocumentsPage({ searchParams }: DocumentsPageProps) {
  const user = await requirePermission("documents:view");
  const params = await searchParams;
  const [t, tCommon, locale, folders, departments] = await Promise.all([
    getTranslations("documents"),
    getTranslations("common"),
    getLocale(),
    listFolders(),
    listDepartmentOptions(),
  ]);
  const filters = {
    q: single(params.q),
    folderSlug: single(params.folder),
    departmentId: single(params.department),
    includeArchived:
      canManageDocuments(user.principal) && single(params.archived) === "1",
  };
  const result = await listDocuments(user.principal, filters, parsePageRequest(params));

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canUploadDocuments(user.principal) ? (
            <Link href="/documents/manage/new" className={buttonVariants()}>
              <Upload aria-hidden="true" />
              {t("upload")}
            </Link>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label={t("folders")} className="space-y-1">
          <Link
            href="/documents"
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm",
              !filters.folderSlug
                ? "bg-surface-muted font-medium"
                : "hover:bg-surface-muted",
            )}
          >
            <FolderOpen className="text-accent size-4" aria-hidden="true" />
            {t("allFolders")}
          </Link>
          {folders.map((folder) => (
            <Link
              key={folder.id}
              href={`/documents?folder=${encodeURIComponent(folder.slug)}`}
              className={cn(
                "flex items-center justify-between gap-2 rounded-md px-3 py-2 text-sm",
                filters.folderSlug === folder.slug
                  ? "bg-surface-muted font-medium"
                  : "hover:bg-surface-muted",
                folder.parentId ? "pl-7" : "",
              )}
            >
              <span className="truncate">{folder.name}</span>
              <span className="text-muted-foreground text-xs">
                {folder._count.documents}
              </span>
            </Link>
          ))}
        </nav>

        <div className="space-y-4">
          <form
            method="get"
            role="search"
            className="grid gap-3 md:grid-cols-[1fr_auto_auto]"
          >
            {filters.folderSlug ? (
              <input type="hidden" name="folder" value={filters.folderSlug} />
            ) : null}
            <label className="relative block">
              <span className="sr-only">{tCommon("search")}</span>
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                type="search"
                name="q"
                defaultValue={filters.q ?? ""}
                placeholder={t("searchPlaceholder")}
                className="pl-9"
              />
            </label>
            <label>
              <span className="sr-only">{t("filterDepartment")}</span>
              <Select
                id="department"
                name="department"
                defaultValue={filters.departmentId ?? ""}
                className="md:w-56"
              >
                <option value="">{t("allDepartments")}</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" variant="secondary">
              {tCommon("search")}
            </Button>
          </form>

          {result.items.length === 0 ? (
            <EmptyState icon={FileText} title={t("empty")} description={t("emptyHint")} />
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>{t("columns.title")}</TableHeaderCell>
                  <TableHeaderCell>{t("columns.folder")}</TableHeaderCell>
                  <TableHeaderCell>{t("columns.version")}</TableHeaderCell>
                  <TableHeaderCell>{t("columns.updated")}</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.items.map((document) => {
                  const latest = document.versions[0];
                  return (
                    <TableRow key={document.id}>
                      <TableCell>
                        <Link
                          href={`/documents/${document.slug}`}
                          className="font-medium hover:underline"
                        >
                          {document.title}
                        </Link>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {document.requiresAcknowledge ? (
                            <Badge variant="warning">{t("badges.acknowledge")}</Badge>
                          ) : null}
                          {document.isSensitive ? (
                            <Badge variant="danger">{t("badges.sensitive")}</Badge>
                          ) : null}
                          {document.archivedAt ? (
                            <Badge>{t("badges.archived")}</Badge>
                          ) : null}
                          {document.department ? (
                            <Badge>{document.department.name}</Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>{document.folder?.name ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {latest
                          ? `v${latest.versionNumber} · ${formatFileSize(latest.sizeBytes)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {formatDate(document.updatedAt, locale)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <Pagination meta={result.meta} searchParams={params} />
        </div>
      </div>
    </div>
  );
}
