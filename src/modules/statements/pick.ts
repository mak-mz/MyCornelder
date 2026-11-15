import type { StatementKind } from "./kinds";

/** Kinds worth reading on the welcome screen (the tagline is a slogan, not a statement). */
const WELCOME_KINDS: ReadonlySet<StatementKind> = new Set(["MISSION", "VISION", "VALUE"]);

/**
 * One of the mission, vision or values, chosen at random, for the screen shown
 * right after sign-in. `random` returns a number in [0, 1), like Math.random.
 */
export function pickWelcomeStatement<T extends { kind: StatementKind }>(
  statements: readonly T[],
  random: () => number = Math.random,
): T | null {
  const eligible = statements.filter((statement) => WELCOME_KINDS.has(statement.kind));
  if (eligible.length === 0) return null;
  const position = Math.min(Math.floor(random() * eligible.length), eligible.length - 1);
  return eligible[position] ?? null;
}
