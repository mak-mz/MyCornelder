import { MAX_MENTIONS } from "./constants";

/**
 * Mentions are stored inside the plain-text body as `@[Name](userId)` tokens.
 * The name in the token is only a hint for the author: when rendering, the
 * real display name comes from the database, so a token cannot impersonate
 * someone ("@[Administração](someId)" still shows someId's own name).
 */
const TOKEN = /@\[([^\]\n]{1,80})\]\(([a-z0-9]{10,40})\)/g;

export type BodySegment =
  { type: "text"; text: string } | { type: "mention"; userId: string; hint: string };

/** Unique mentioned user ids, in order of first appearance (capped). */
export function extractMentionIds(body: string): string[] {
  const ids: string[] = [];
  for (const match of body.matchAll(TOKEN)) {
    const id = match[2];
    if (!ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_MENTIONS) break;
  }
  return ids;
}

/** Splits a body into text and mention segments for escaped rendering. */
export function splitMentions(body: string): BodySegment[] {
  const segments: BodySegment[] = [];
  let last = 0;
  for (const match of body.matchAll(TOKEN)) {
    const start = match.index ?? 0;
    if (start > last) segments.push({ type: "text", text: body.slice(last, start) });
    segments.push({ type: "mention", userId: match[2], hint: match[1] });
    last = start + match[0].length;
  }
  if (last < body.length) segments.push({ type: "text", text: body.slice(last) });
  return segments;
}

/** The body as plain text, with mentions shown as "@Name" (for notifications). */
export function plainText(body: string, names: ReadonlyMap<string, string>): string {
  return splitMentions(body)
    .map((segment) =>
      segment.type === "text"
        ? segment.text
        : `@${names.get(segment.userId) ?? segment.hint}`,
    )
    .join("");
}

/** Builds the token the composer inserts when a colleague is picked. */
export function mentionToken(name: string, userId: string): string {
  const safeName =
    name
      .replace(/[[\]\n()]/g, " ")
      .trim()
      .slice(0, 80) || "?";
  return `@[${safeName}](${userId})`;
}

/** A colleague picked in the editor, shown there as "@Name". */
export interface MentionPick {
  userId: string;
  name: string;
}

/**
 * Stored body → what the editor shows: tokens become "@Name" (real names),
 * plus the picks needed to turn them back into tokens on save.
 */
export function toEditorText(
  body: string,
  names: Readonly<Record<string, string>>,
): { text: string; picks: MentionPick[] } {
  const picks: MentionPick[] = [];
  const text = splitMentions(body)
    .map((segment) => {
      if (segment.type === "text") return segment.text;
      const name = names[segment.userId] ?? segment.hint;
      if (!picks.some((pick) => pick.userId === segment.userId)) {
        picks.push({ userId: segment.userId, name });
      }
      return `@${name}`;
    })
    .join("");
  return { text, picks };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Editor text → stored body: every "@Name" of a picked colleague becomes a
 * token. Longer names go first so "@Ana Silva" wins over "@Ana". A pick
 * whose "@Name" was deleted from the text simply disappears.
 */
export function toStoredBody(text: string, picks: readonly MentionPick[]): string {
  const ordered = [...picks].sort((a, b) => b.name.length - a.name.length);
  let result = text;
  for (const pick of ordered) {
    const pattern = new RegExp(`@${escapeRegExp(pick.name)}(?![\\p{L}\\p{N}])`, "gu");
    result = result.replace(pattern, () => mentionToken(pick.name, pick.userId));
  }
  return result;
}

/**
 * Reads the editor's picks sent with a form (untrusted JSON). Names are only
 * hints and ids are checked again on the server (active, allowed to see it).
 */
export function parseMentionPicks(raw: unknown): MentionPick[] {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 5000) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const picks: MentionPick[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const { userId, name } = item as Record<string, unknown>;
    if (typeof userId !== "string" || !/^[a-z0-9]{10,40}$/.test(userId)) continue;
    if (typeof name !== "string" || name.trim().length === 0 || name.length > 80)
      continue;
    if (picks.some((pick) => pick.userId === userId)) continue;
    picks.push({ userId, name: name.trim() });
    if (picks.length >= MAX_MENTIONS) break;
  }
  return picks;
}

/** Lower-case, accent-free form for name matching ("Luísa" ~ "luisa"). */
export function foldForSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/** True when every word typed appears at the start of a word in the name. */
export function nameMatches(name: string, query: string): boolean {
  const words = foldForSearch(name).split(/[\s'.-]+/);
  return foldForSearch(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => words.some((word) => word.startsWith(part)));
}

/** Short excerpt for notifications, without breaking words where possible. */
export function excerpt(text: string, max = 120): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
