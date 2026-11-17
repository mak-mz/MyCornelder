/**
 * Turns Markdown into HTML that a machine translator (Google Translate, in
 * HTML mode) can translate without breaking it, and back again.
 *
 * Whatever must stay as written (code, links, e-mail addresses, Markdown
 * markers at the start of a line, hashtags, mentions and the company's proper
 * nouns) is wrapped in `<span translate="no">`. Bold becomes `<b>` so the words
 * inside are still translated, and line breaks become `<br>`.
 */

/** Proper nouns that must never be translated. Longest first. */
const PROPER_NOUNS = [
  "Cornelder de Moçambique",
  "MyCornelder",
  "Cornelder",
  "CdM Play",
  "CdM",
  "Pulse",
  "Beira",
  "Maputo",
] as const;

const LINE_MARKER = /(?<=^|\n)[ \t]*(?:#{1,6}|[-*+]|\d+[.)]|>)[ \t]+/.source;

const PROTECTED_PATTERNS = [
  /```[\s\S]*?```/.source, // fenced code
  /`[^`\n]+`/.source, // inline code
  /@\[[^\]\n]{1,80}\]\([a-z0-9]{10,40}\)/.source, // a Pulse mention token
  /\]\([^)\s]*\)/.source, // a Markdown link's target
  /https?:\/\/[^\s<>()]+/.source, // bare URL
  /\bwww\.[^\s<>()]+/.source,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.source, // e-mail address
  LINE_MARKER,
  /(?<![\p{L}\p{N}&])[#@][\p{L}\p{N}_.-]*[\p{L}\p{N}_]/u.source, // hashtag or mention
  `(?<![\\p{L}\\p{N}])(?:${PROPER_NOUNS.join("|")})(?![\\p{L}\\p{N}])`,
];

/**
 * For translators that take plain text only: the same protected parts, minus
 * proper nouns and bold markers. Cutting sentences there would lose their
 * context, and the free Google service keeps names and `**bold**` as written.
 */
const STRUCTURE = new RegExp(`(${PROTECTED_PATTERNS.slice(0, -1).join("|")}|\\n)`, "gu");

export interface TextPart {
  text: string;
  translate: boolean;
}

/**
 * Splits text into parts to translate and parts to keep exactly as written
 * (links, code, mentions, Markdown markers, line breaks), so
 * that joining every part's text gives the original back.
 */
export function splitProtected(text: string): TextPart[] {
  return text
    .split(STRUCTURE)
    .map((part, index) => ({
      text: part,
      translate: index % 2 === 0 && part.trim() !== "",
    }))
    .filter((part) => part.text !== "");
}

const BOLD = "**";
const NEWLINE = "\n";
const TOKENS = new RegExp(`(${PROTECTED_PATTERNS.join("|")}|\\*\\*|\\n)`, "gu");

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (/^#x/i.test(entity)) {
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith("#")) return String.fromCodePoint(Number(entity.slice(1)));
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Markdown text → HTML ready for the translator. */
export function toTranslatableHtml(text: string): string {
  const boldIsBalanced = (text.split(BOLD).length - 1) % 2 === 0;
  let boldOpen = false;

  return text
    .split(TOKENS)
    .map((part, index) => {
      const isToken = index % 2 === 1;
      if (!isToken) return escapeHtml(part);
      if (part === NEWLINE) return "<br>";
      if (part === BOLD && boldIsBalanced) {
        boldOpen = !boldOpen;
        return boldOpen ? "<b>" : "</b>";
      }
      return `<span translate="no">${escapeHtml(part)}</span>`;
    })
    .join("");
}

const SPAN = /<span translate="no">([\s\S]*?)<\/span>/g;
const PLACEHOLDER = /\u0000(\d+)\u0000/g;
const SPACED_LINE_MARKER = /(^|\n)([ \t]*(?:#{1,6}|[-*+]|\d+[.)]|>))[ \t]+/g;

/** Translated HTML → Markdown text, with the protected parts as they were. */
export function fromTranslatedHtml(html: string): string {
  const kept: string[] = [];
  const withPlaceholders = html.replace(SPAN, (_match, inner: string) => {
    kept.push(decodeEntities(inner));
    return `\u0000${kept.length - 1}\u0000`;
  });

  const markdown = decodeEntities(
    withPlaceholders
      .replace(/[ \t]*<br\s*\/?>[ \t]*/gi, NEWLINE)
      .replace(/<b>\s*/gi, BOLD)
      .replace(/\s*<\/b>/gi, BOLD)
      .replace(/<\/?span[^>]*>/gi, ""),
  );

  return markdown
    .replace(PLACEHOLDER, (_match, index: string) => kept[Number(index)] ?? "")
    .replace(SPACED_LINE_MARKER, "$1$2 ");
}

/**
 * Splits text into pieces of at most `maxLength` characters, cutting at line
 * ends where possible, so that `pieces.join("") === text`.
 */
export function splitForTranslation(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text];
  const lines = text.split(/(?<=\n)/).flatMap((line) => hardSplit(line, maxLength));
  const pieces: string[] = [];
  let current = "";
  for (const line of lines) {
    if (current && current.length + line.length > maxLength) {
      pieces.push(current);
      current = "";
    }
    current += line;
  }
  if (current) pieces.push(current);
  return pieces;
}

function hardSplit(line: string, maxLength: number): string[] {
  if (line.length <= maxLength) return [line];
  const pieces: string[] = [];
  for (let start = 0; start < line.length; start += maxLength) {
    pieces.push(line.slice(start, start + maxLength));
  }
  return pieces;
}
