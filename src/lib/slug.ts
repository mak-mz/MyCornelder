const MAX_SLUG_LENGTH = 80;

/** URL-safe slug: lower-case ASCII, hyphen-separated, diacritics stripped. */
export function slugify(input: string): string {
  const slug = input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
  return slug || "item";
}

/**
 * Returns a slug not present in `existing` by appending `-2`, `-3`, …
 * The caller supplies the set of conflicting slugs (usually from a prefix query).
 */
export function uniqueSlug(base: string, existing: ReadonlySet<string>): string {
  const root = slugify(base);
  if (!existing.has(root)) return root;
  let counter = 2;
  while (existing.has(`${root}-${counter}`)) counter += 1;
  return `${root}-${counter}`;
}
