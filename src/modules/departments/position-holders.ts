import { z } from "zod";
import { ORG_POSITIONS, type OrgPosition } from "./organogram";

/** User id holding each org chart position; null when not set. */
export type PositionHolderIds = Record<OrgPosition, string | null>;

const holderId = z.string().min(1).max(40).nullable().catch(null);

const holdersSchema = z
  .object({ MANAGING_DIRECTOR: holderId, DEPUTY_DIRECTOR: holderId })
  .partial();

/** Reads the stored setting, tolerating a missing or malformed value. */
export function parsePositionHolders(value: unknown): PositionHolderIds {
  const parsed = holdersSchema.safeParse(value);
  const saved = parsed.success ? parsed.data : {};
  return Object.fromEntries(
    ORG_POSITIONS.map((position) => [position, saved[position] ?? null]),
  ) as PositionHolderIds;
}

/** Longest note an admin can write under the org chart. */
export const CHART_NOTE_MAX_LENGTH = 2000;

const noteSchema = z.object({ text: z.string().max(CHART_NOTE_MAX_LENGTH) });

/**
 * The note shown under the org chart, or null when no admin has saved one
 * (the page then shows the default text). An empty string hides the note.
 */
export function parseChartNote(value: unknown): string | null {
  const parsed = noteSchema.safeParse(value);
  return parsed.success ? parsed.data.text : null;
}

/** The positions a person holds (one person can hold several). */
export function positionsHeldBy(
  holders: PositionHolderIds,
  userId: string,
): OrgPosition[] {
  return ORG_POSITIONS.filter((position) => holders[position] === userId);
}
