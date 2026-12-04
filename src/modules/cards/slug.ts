import { randomBytes } from "node:crypto";
import { slugify, uniqueSlug } from "@/lib/slug";

/** Used when a display name has no letters or digits left after slugifying. */
const FALLBACK_SLUG = "cartao";
const MAX_SLUG_LENGTH = 80;
const MAX_REISSUE_ATTEMPTS = 10;
/** 8 base32 characters = 40 bits; `randomSlugSuffix` gives 10 (50 bits). */
const MIN_SUFFIX_LENGTH = 8;
const SUFFIX_LENGTH = 10;
const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

function baseName(displayName: string): string {
  return /[\p{L}\p{N}]/u.test(displayName) ? displayName : FALLBACK_SLUG;
}

/** Readable, unique public slug for a new card: `ana-machava`, then `ana-machava-2`. */
export function cardSlug(displayName: string, existing: ReadonlySet<string>): string {
  return uniqueSlug(baseName(displayName), existing);
}

/** Crypto-random lower-case base32 suffix for reissued slugs. */
export function randomSlugSuffix(): string {
  return Array.from(randomBytes(SUFFIX_LENGTH), (byte) => BASE32[byte % 32]).join("");
}

/**
 * Slug for a reissued card. The random suffix means the old, revoked URL can't
 * be reached again by guessing the next number. `randomSuffix` is injected so
 * tests are deterministic; production passes `randomSlugSuffix`.
 */
export function reissueSlug(
  displayName: string,
  existing: ReadonlySet<string>,
  randomSuffix: () => string,
): string {
  for (let attempt = 0; attempt < MAX_REISSUE_ATTEMPTS; attempt += 1) {
    const suffix = randomSuffix();
    if (!/^[a-z0-9]+$/.test(suffix) || suffix.length < MIN_SUFFIX_LENGTH) {
      throw new Error("Reissue suffix must be at least 8 lower-case letters or digits.");
    }
    const room = MAX_SLUG_LENGTH - suffix.length - 1;
    const root = slugify(baseName(displayName)).slice(0, room).replace(/-+$/g, "");
    const candidate = `${root}-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  throw new Error("Could not find a free slug for the reissued card.");
}

const CARD_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** True for a string shaped like a card slug; routes check this before any query. */
export function isCardSlug(value: string): boolean {
  return value.length <= MAX_SLUG_LENGTH && CARD_SLUG.test(value);
}
