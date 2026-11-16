/** A search parameter as Next.js passes it to a page. */
export type SearchParam = string | string[] | undefined;

/** The first value of a search parameter, as given. */
export function firstParam(value: SearchParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The first value of a search parameter, trimmed; blank becomes undefined. */
export function firstParamText(value: SearchParam): string | undefined {
  return firstParam(value)?.trim() || undefined;
}
