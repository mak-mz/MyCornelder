export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageRequest {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
}

export interface Paginated<T> {
  items: T[];
  meta: PageMeta;
}

/** Parses `page` / `pageSize` search params defensively. */
export function parsePageRequest(
  params: { page?: string | string[]; pageSize?: string | string[] },
  defaultPageSize = DEFAULT_PAGE_SIZE,
): PageRequest {
  const page = Math.max(1, toInt(params.page, 1));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, toInt(params.pageSize, defaultPageSize)),
  );
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function buildPageMeta(request: PageRequest, total: number): PageMeta {
  const totalPages = Math.max(1, Math.ceil(total / request.pageSize));
  return {
    page: request.page,
    pageSize: request.pageSize,
    total,
    totalPages,
    hasPrevious: request.page > 1,
    hasNext: request.page < totalPages,
  };
}

function toInt(value: string | string[] | undefined, fallback: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
