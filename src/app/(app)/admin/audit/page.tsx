import { ScrollText } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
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
import { formatDateTime } from "@/lib/format";
import { parsePageRequest } from "@/lib/pagination";
import { AUDIT_CATEGORIES, listAuditEntries } from "@/modules/admin/audit-queries";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.audit");
  return { title: t("title") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

function parseDay(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return new Date(`${value}T${endOfDay ? "23:59:59" : "00:00:00"}Z`);
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("admin:audit_log");
  const params = await searchParams;
  const [t, tCommon, locale] = await Promise.all([
    getTranslations("admin.audit"),
    getTranslations("common"),
    getLocale(),
  ]);
  const category = AUDIT_CATEGORIES.find((entry) => entry === single(params.category));
  const result = await listAuditEntries(
    {
      category,
      actor: single(params.actor),
      from: parseDay(single(params.from), false),
      to: parseDay(single(params.to), true),
    },
    parsePageRequest(params, 50),
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <form method="get" className="grid gap-3 md:grid-cols-[auto_1fr_auto_auto_auto]">
        <label>
          <span className="text-muted-foreground mb-1 block text-xs">
            {t("category")}
          </span>
          <Select
            id="category"
            name="category"
            defaultValue={category ?? ""}
            className="md:w-48"
          >
            <option value="">{t("allCategories")}</option>
            {AUDIT_CATEGORIES.map((entry) => (
              <option key={entry} value={entry}>
                {entry}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="text-muted-foreground mb-1 block text-xs">{t("actor")}</span>
          <Input
            name="actor"
            defaultValue={single(params.actor) ?? ""}
            placeholder={t("actorPlaceholder")}
          />
        </label>
        <label>
          <span className="text-muted-foreground mb-1 block text-xs">{t("from")}</span>
          <Input name="from" type="date" defaultValue={single(params.from) ?? ""} />
        </label>
        <label>
          <span className="text-muted-foreground mb-1 block text-xs">{t("to")}</span>
          <Input name="to" type="date" defaultValue={single(params.to) ?? ""} />
        </label>
        <Button type="submit" variant="secondary" className="self-end">
          {tCommon("search")}
        </Button>
      </form>

      {result.items.length === 0 ? (
        <EmptyState icon={ScrollText} title={tCommon("noResults")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.when")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.actor")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.action")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.entity")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.details")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {formatDateTime(entry.createdAt, locale)}
                </TableCell>
                <TableCell className="text-xs">
                  {entry.actor
                    ? (entry.actor.profile?.displayName ?? entry.actor.email)
                    : t("system")}
                  {entry.ipAddress ? (
                    <span className="text-muted-foreground block">{entry.ipAddress}</span>
                  ) : null}
                </TableCell>
                <TableCell>
                  <code className="text-xs">{entry.action}</code>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {entry.entityType
                    ? `${entry.entityType} ${entry.entityId?.slice(-8) ?? ""}`
                    : "—"}
                </TableCell>
                <TableCell className="max-w-xs">
                  {entry.metadata ? (
                    <details>
                      <summary className="text-primary cursor-pointer text-xs">
                        {t("view")}
                      </summary>
                      <pre className="bg-surface-muted mt-1 max-h-40 overflow-auto rounded p-2 text-[11px]">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    </details>
                  ) : (
                    "—"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
