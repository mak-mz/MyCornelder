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

type SearchParams = Record<string, string | string[] | undefined>;

interface DirectoryPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("directory") };
}

function single(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim() || undefined;
}

export default async function DirectoryPage({ searchParams }: DirectoryPageProps) {
  await requirePermission("directory:view");
  const params = await searchParams;
  const t = await getTranslations("directory");
  const tCommon = await getTranslations("common");

  const filters = {
    q: single(params.q),
    departmentId: single(params.department),
    locationId: single(params.location),
  };
  const [result, departments, locations] = await Promise.all([
    searchEmployees(filters, parsePageRequest(params, 24)),
    listDepartmentOptions(),
    listLocationOptions(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />

      <form
        method="get"
        role="search"
        aria-label={t("searchLabel")}
        className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]"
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
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.items.map((employee) => (
            <EmployeeCard key={employee.userId} employee={employee} />
          ))}
        </ul>
      )}

      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}
