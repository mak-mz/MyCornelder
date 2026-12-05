import { Printer, Search, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { IssueCardsForm } from "@/components/cards/admin/issue-cards-form";
import { SelectAllCheckbox } from "@/components/cards/admin/select-all-checkbox";
import { CARD_STATUS_BADGE } from "@/components/cards/card-status";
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
import { parsePageRequest } from "@/lib/pagination";
import type { SearchParam } from "@/lib/search-params";
import { type CardStatusFilter, parseCardFilters } from "@/modules/cards/admin-filters";
import {
  type CardPersonRow,
  listCardPeople,
  listFilterOptions,
} from "@/modules/cards/admin-queries";

type SearchParams = Record<string, SearchParam>;

const ISSUE_FORM_ID = "issue-cards";
const PAGE_SIZE = 50;
const STATUS_FILTERS: readonly CardStatusFilter[] = [
  "NONE",
  "PENDING",
  "DRAFT",
  "ACTIVE",
  "SUSPENDED",
  "REVOKED",
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("adminCards.people");
  return { title: t("title") };
}

export default async function CardPeoplePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requirePermission("cards:issue");
  const params = await searchParams;
  const filters = parseCardFilters(params);
  const [t, tStatus, tCommon, options, result] = await Promise.all([
    getTranslations("adminCards.people"),
    getTranslations("adminCards.status"),
    getTranslations("common"),
    listFilterOptions(),
    listCardPeople(filters, parsePageRequest(params, PAGE_SIZE)),
  ]);
  // Issuing and the QR sheet apply the search and placement, not the status.
  const placement = {
    q: filters.q,
    departmentId: filters.departmentId,
    locationId: filters.locationId,
  };
  const sheetQuery = new URLSearchParams(
    Object.entries(placement).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  ).toString();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Link
            href={`/admin/cards/qr-sheet${sheetQuery ? `?${sheetQuery}` : ""}`}
            className={buttonVariants({ variant: "secondary" })}
          >
            <Printer aria-hidden="true" />
            {t("printQr")}
          </Link>
        }
      />

      <form
        method="get"
        role="search"
        className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto_auto]"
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
            defaultValue={filters.q ?? ""}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
          />
        </label>
        <FilterSelect
          name="departmentId"
          label={t("columns.department")}
          allLabel={t("allDepartments")}
          value={filters.departmentId}
          options={options.departments}
        />
        <FilterSelect
          name="locationId"
          label={t("location")}
          allLabel={t("allLocations")}
          value={filters.locationId}
          options={options.locations}
        />
        <FilterSelect
          name="status"
          label={t("columns.status")}
          allLabel={t("allStatuses")}
          value={filters.status}
          options={STATUS_FILTERS.map((id) => ({ id, name: tStatus(id) }))}
        />
        <Button type="submit" variant="secondary">
          {t("filter")}
        </Button>
      </form>

      <IssueCardsForm formId={ISSUE_FORM_ID} filters={placement} />

      {result.items.length === 0 ? (
        <EmptyState icon={Users} title={tCommon("noResults")} />
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell className="w-10">
                <SelectAllCheckbox formId={ISSUE_FORM_ID} label={t("selectAll")} />
              </TableHeaderCell>
              <TableHeaderCell>{t("columns.person")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.department")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.template")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.status")}</TableHeaderCell>
              <TableHeaderCell>{t("columns.published")}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.items.map((person) => (
              <PersonRow
                key={person.id}
                person={person}
                selectLabel={t("select", { name: displayName(person) })}
                statusLabel={tStatus(person.businessCard?.status ?? "NONE")}
                yes={t("yes")}
                no={t("no")}
              />
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination meta={result.meta} searchParams={params} />
    </div>
  );
}

function displayName(person: CardPersonRow): string {
  return person.profile?.displayName ?? person.email;
}

function PersonRow(props: {
  person: CardPersonRow;
  selectLabel: string;
  statusLabel: string;
  yes: string;
  no: string;
}) {
  const { person } = props;
  const card = person.businessCard;
  return (
    <TableRow>
      <TableCell>
        {card ? null : (
          <input
            type="checkbox"
            name="userId"
            value={person.id}
            form={ISSUE_FORM_ID}
            aria-label={props.selectLabel}
            className="accent-accent size-4"
          />
        )}
      </TableCell>
      <TableCell>
        {card ? (
          <Link href={`/admin/cards/${card.id}`} className="font-medium hover:underline">
            {displayName(person)}
          </Link>
        ) : (
          <span className="font-medium">{displayName(person)}</span>
        )}
        <p className="text-muted-foreground text-xs">
          {person.profile?.jobTitle ?? person.email}
        </p>
      </TableCell>
      <TableCell>{person.profile?.department?.name ?? "—"}</TableCell>
      <TableCell>{card?.template.name ?? "—"}</TableCell>
      <TableCell>
        {card ? (
          <Badge variant={CARD_STATUS_BADGE[card.status]}>{props.statusLabel}</Badge>
        ) : (
          <span className="text-muted-foreground">{props.statusLabel}</span>
        )}
      </TableCell>
      <TableCell>{card ? (card.publishConsentAt ? props.yes : props.no) : "—"}</TableCell>
    </TableRow>
  );
}

function FilterSelect(props: {
  name: string;
  label: string;
  allLabel: string;
  value: string | undefined;
  options: readonly { id: string; name: string }[];
}) {
  return (
    <label>
      <span className="sr-only">{props.label}</span>
      <Select name={props.name} defaultValue={props.value ?? ""} className="md:w-48">
        <option value="">{props.allLabel}</option>
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
