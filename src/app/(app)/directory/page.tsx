import { Search, Users } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmployeeCard } from "@/components/directory/employee-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { requirePermission } from "@/lib/auth/principal";
import { parsePageRequest } from "@/lib/pagination";
import {
  listDepartmentOptions,
  listLocationOptions,
  searchEmployees,
} from "@/modules/directory/queries";
import { firstParamText } from "@/lib/search-params";
import { DIRECTORY_SORTS, parseDirectorySort } from "@/modules/directory/schemas";
import { can } from "@/modules/authorization/policy";
import { featuredBadgesByUser } from "@/modules/play/queries";
import { getHiddenNavItems } from "@/modules/settings/service";

type SearchParams = Record<string, string | string[] | undefined>;

interface DirectoryPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("directory") };
}

export default async function DirectoryPage({ searchParams }: DirectoryPageProps) {
  const user = await requirePermission("directory:view");
  const params = await searchParams;
  const t = await getTranslations("directory");
  const tCommon = await getTranslations("common");

  const filters = {
    q: firstParamText(params.q),
    departmentId: firstParamText(params.department),
    locationId: firstParamText(params.location),
    sort: parseDirectorySort(firstParamText(params.sort)),
  };
  const [result, departments, locations, hiddenNav] = await Promise.all([
    searchEmployees(filters, parsePageRequest(params, 24), user.principal),
    listDepartmentOptions(),
    listLocationOptions(),
    getHiddenNavItems(),
  ]);
  // CdM Play trophies, unless the viewer can't see CdM Play or it is hidden.
  const showBadges = can(user.principal, "play:view") && !hiddenNav.includes("play");
  const badges = showBadges
    ? await featuredBadgesByUser(result.items.map((employee) => employee.userId))
    : new Map();

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <form
        method="get"
        role="search"
        aria-label={t("searchLabel")}
        className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto_auto]"
      >
        <label className="relative block">
          <span className="sr-only">{t("searchLabel")}</span>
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
        <label>
          <span className="sr-only">{t("filterLocation")}</span>
          <Select
            id="location"
            name="location"
            defaultValue={filters.locationId ?? ""}
            className="md:w-48"
          >
            <option value="">{t("allLocations")}</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          <span className="sr-only">{t("sort.label")}</span>
          <Select id="sort" name="sort" defaultValue={filters.sort} className="md:w-52">
            {DIRECTORY_SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {t(`sort.${sort}`)}
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          {tCommon("search")}
        </Button>
      </form>

      <p className="text-muted-foreground text-sm" aria-live="polite">
        {t("resultCount", { count: result.meta.total })}
      </p>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={tCommon("noResults")}
          description={t("emptyHint")}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {result.items.map((employee) => (
            <EmployeeCard
              key={employee.userId}
              employee={employee}
              badges={badges.get(employee.userId) ?? []}
            />
          ))}
        </ul>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
