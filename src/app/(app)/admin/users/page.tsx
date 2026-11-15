import { FileSpreadsheet, Search, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeProps } from "@/components/ui/badge";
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
import type { UserStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { profilePhotoUrl } from "@/lib/photos";
import { parsePageRequest } from "@/lib/pagination";
import { listRoleOptions, listUsers } from "@/modules/admin/users/queries";

type SearchParams = Record<string, string | string[] | undefined>;

const STATUSES: UserStatus[] = ["ACTIVE", "SUSPENDED", "DEACTIVATED", "INVITED"];
const STATUS_VARIANT: Record<UserStatus, NonNullable<BadgeProps["variant"]>> = {
  ACTIVE: "success",
  SUSPENDED: "warning",
  DEACTIVATED: "neutral",
  INVITED: "info",
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.users");
  return { title: t("title") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("employees:manage");
  const params = await searchParams;
  const [t, tCommon, tRoles, locale, roles] = await Promise.all([
    getTranslations("admin.users"),
    getTranslations("common"),
    getTranslations("roles"),
    getLocale(),
    listRoleOptions(),
  ]);
  const status = STATUSES.find((entry) => entry === single(params.status));
  const result = await listUsers(
    { q: single(params.q), status, roleKey: single(params.role) },
    parsePageRequest(params, 25),
  );
  const now = new Date();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <Link
              href="/admin/users/import"
              className={buttonVariants({ variant: "secondary" })}
            >
              <FileSpreadsheet aria-hidden="true" />
              {t("import")}
            </Link>
            <Link href="/admin/users/new" className={buttonVariants()}>
              <UserPlus aria-hidden="true" />
              {t("new")}
            </Link>
          </>
        }
      />
      {params.deleted ? <Alert variant="success">{t("delete.done")}</Alert> : null}

      <form
        method="get"
        role="search"
        className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]"
      >
        <label className="relative block">
          <span className="sr-only">{tCommon("search")}</span>
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={single(params.q) ?? ""}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
          />
        </label>
        <label>
          <span className="sr-only">{t("fields.status")}</span>
          <Select
            id="status"
            name="status"
            defaultValue={status ?? ""}
            className="md:w-44"
          >
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((entry) => (
              <option key={entry} value={entry}>
                {t(`status.${entry}`)}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="sr-only">{t("fields.roles")}</span>
          <Select
            id="role"
            name="role"
            defaultValue={single(params.role) ?? ""}
            className="md:w-56"
          >
            <option value="">{t("allRoles")}</option>
            {roles.map((role) => (
              <option key={role.key} value={role.key}>
                {tRoles(`${role.key}.name`)}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          {tCommon("search")}
        </Button>
      </form>

      {result.items.length === 0 ? (
        <EmptyState icon={Users} title={tCommon("noResults")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t("columns.user")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.department")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.roles")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.lastLogin")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((user) => (
              <TableRow key={user.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar
                      name={user.profile?.displayName ?? user.email}
                      src={profilePhotoUrl(user.id, user.profile?.photoKey)}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-medium hover:underline"
                      >
                        {user.profile?.displayName ?? user.email}
                      </Link>
                      <p className="text-muted-foreground text-xs">{user.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{user.profile?.department?.name ?? "—"}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {user.roles
                      .filter(({ role }) => role.key !== "employee")
                      .map(({ role }) => (
                        <Badge key={role.key} variant="info">
                          {tRoles(`${role.key}.name`)}
                        </Badge>
                      ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={STATUS_VARIANT[user.status]}>
                      {t(`status.${user.status}`)}
                    </Badge>
                    {user.lockedUntil && user.lockedUntil > now ? (
                      <Badge variant="danger">{t("locked")}</Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {user.lastLoginAt
                    ? formatDateTime(user.lastLoginAt, locale)
                    : t("never")}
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
