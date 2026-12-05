import type { CardStatus } from "@/generated/prisma/enums";
import { type SearchParam, firstParamText } from "@/lib/search-params";

/**
 * "NONE" lists the people who have no card yet; "PENDING" the cards the
 * holder has not published (draft, or active without consent).
 */
export type CardStatusFilter = CardStatus | "NONE" | "PENDING";

export interface CardPeopleFilters {
  q?: string;
  departmentId?: string;
  locationId?: string;
  status?: CardStatusFilter;
}

const STATUS_FILTERS: readonly CardStatusFilter[] = [
  "NONE",
  "PENDING",
  "DRAFT",
  "ACTIVE",
  "SUSPENDED",
  "REVOKED",
];
const RECORD_ID = /^[a-z0-9]{1,64}$/i;
const MAX_QUERY_LENGTH = 100;

function recordId(value: SearchParam): string | undefined {
  const text = firstParamText(value);
  return text && RECORD_ID.test(text) ? text : undefined;
}

/**
 * The card list filters from search params or form fields. Anything
 * malformed is dropped rather than rejected, so a bad link still opens.
 */
export function parseCardFilters(params: Record<string, SearchParam>): CardPeopleFilters {
  const q = firstParamText(params.q)?.slice(0, MAX_QUERY_LENGTH);
  const status = STATUS_FILTERS.find((entry) => entry === firstParamText(params.status));
  const filters: CardPeopleFilters = {
    q,
    departmentId: recordId(params.departmentId),
    locationId: recordId(params.locationId),
    status,
  };
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  ) as CardPeopleFilters;
}
