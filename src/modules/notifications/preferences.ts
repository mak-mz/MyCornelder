import type { NotificationType } from "@/generated/prisma/enums";

/**
 * Which notification types an employee may switch off, grouped for the
 * settings page, and their defaults. Document acknowledgements, feedback
 * replies and system messages are always delivered (they need an answer or
 * concern the employee directly). Reactions are opt-in to keep noise down.
 */
export const PREFERENCE_GROUPS = {
  pulse: [
    "PULSE_MENTION",
    "PULSE_COMMENT",
    "PULSE_REPLY",
    "PULSE_REACTION",
    "PULSE_GROUP",
    "IDEA_STATUS",
  ],
  company: ["ANNOUNCEMENT", "RECOGNITION", "EVENT_REMINDER", "EVENT_RSVP", "PLAY"],
} as const satisfies Record<string, readonly NotificationType[]>;

export type PreferenceGroup = keyof typeof PREFERENCE_GROUPS;

export const CONFIGURABLE_TYPES: readonly NotificationType[] =
  Object.values(PREFERENCE_GROUPS).flat();

/** Off unless the employee turns it on. */
const OPT_IN_TYPES: ReadonlySet<NotificationType> = new Set(["PULSE_REACTION"]);

export function defaultInApp(type: NotificationType): boolean {
  return !OPT_IN_TYPES.has(type);
}

export function isConfigurable(type: string): type is NotificationType {
  return (CONFIGURABLE_TYPES as readonly string[]).includes(type);
}

/** Saved choices merged over the defaults, one entry per configurable type. */
export function effectivePreferences(
  saved: readonly { type: NotificationType; inApp: boolean }[],
): Record<NotificationType, boolean> {
  const byType = new Map(saved.map((row) => [row.type, row.inApp]));
  return Object.fromEntries(
    CONFIGURABLE_TYPES.map((type) => [type, byType.get(type) ?? defaultInApp(type)]),
  ) as Record<NotificationType, boolean>;
}

/** Reads the settings form: a checked box means "notify me". */
export function preferencesFromForm(
  form: FormData,
): { type: NotificationType; inApp: boolean }[] {
  return CONFIGURABLE_TYPES.map((type) => ({ type, inApp: form.get(type) === "on" }));
}

/** How often the open intranet checks for new notifications. */
export const UNREAD_POLL_MS = 60_000;
