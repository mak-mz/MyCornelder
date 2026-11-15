/** Kinds of company statement, in the order the admin form offers them. */
export const STATEMENT_KINDS = ["MISSION", "VISION", "VALUE", "TAGLINE"] as const;
export type StatementKind = (typeof STATEMENT_KINDS)[number];
