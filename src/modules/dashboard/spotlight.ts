import "server-only";
import { getLocale } from "next-intl/server";
import type { CurrentUser } from "@/lib/auth/principal";
import { logger } from "@/lib/logger";
import { maputoDate } from "@/lib/maputo-time";
import { listRunningCampaigns } from "@/modules/campaigns/queries";
import { listEventsInRange } from "@/modules/events/queries";
import type { EmergencyContact } from "@/modules/oncall/contacts";
import { getEmergencyContacts, getRosterHighlights } from "@/modules/oncall/queries";
import { formatWeekRange } from "@/modules/oncall/week";
import { eventDaysInMonth } from "./calendar";

const DAY_MS = 86_400_000;
/** 1 Jan 2024 was a Monday: the first of seven days to name the weekdays. */
const A_MONDAY = Date.UTC(2024, 0, 1);

/**
 * Everything the sidebar's rotating highlights need, as plain data. Dates are
 * formatted here: the browser's Intl output can differ from Node's by a space,
 * which breaks hydration.
 */
export interface SpotlightData {
  onCall: { when: "thisWeek" | "nextWeek"; range: string; isFresh: boolean } | null;
  campaigns: { id: string; title: string; imageUrl: string; href: string | null }[];
  calendar: {
    year: number;
    month: number;
    today: number;
    eventDays: number[];
    /** "Novembro" (the card is narrow; the year is obvious) */
    monthLabel: string;
    /** Monday-first narrow names: S T Q Q S S D */
    weekdays: string[];
  };
  contacts: EmergencyContact[];
}

/** A table sent on Friday for next week takes over from the current one. */
function pickOnCall(
  highlights: Awaited<ReturnType<typeof getRosterHighlights>>,
  locale: string,
): SpotlightData["onCall"] {
  const shown = highlights.upcoming?.isFresh
    ? { roster: highlights.upcoming, when: "nextWeek" as const }
    : highlights.current
      ? { roster: highlights.current, when: "thisWeek" as const }
      : highlights.upcoming
        ? { roster: highlights.upcoming, when: "nextWeek" as const }
        : null;
  if (!shown) return null;
  return {
    when: shown.when,
    range: formatWeekRange(shown.roster.weekStart, shown.roster.weekEnd, locale),
    isFresh: shown.roster.isFresh,
  };
}

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

function calendarLabels(year: number, month: number, locale: string) {
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  return {
    monthLabel: capitalise(monthName.format(new Date(Date.UTC(year, month, 1)))),
    weekdays: Array.from({ length: 7 }, (_, i) =>
      weekday.format(new Date(A_MONDAY + i * DAY_MS)),
    ),
  };
}

async function loadSpotlight(user: CurrentUser, now: Date): Promise<SpotlightData> {
  const today = maputoDate(now);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  // A day of margin either side: event times are UTC, the month is Maputo's.
  const from = new Date(Date.UTC(year, month, 1) - DAY_MS);
  const to = new Date(Date.UTC(year, month + 1, 1) + DAY_MS);
  const [locale, highlights, campaigns, events, contacts] = await Promise.all([
    getLocale(),
    getRosterHighlights(now),
    listRunningCampaigns(now),
    listEventsInRange(user.principal, from, to),
    getEmergencyContacts(),
  ]);
  return {
    onCall: pickOnCall(highlights, locale),
    campaigns: campaigns
      .filter((campaign) => campaign.media?.kind === "image")
      .map((campaign) => ({
        id: campaign.id,
        title: campaign.title,
        imageUrl: campaign.media?.url ?? "",
        href: campaign.ctaUrl,
      })),
    calendar: {
      year,
      month,
      today: today.getUTCDate(),
      eventDays: eventDaysInMonth(events, year, month),
      ...calendarLabels(year, month, locale),
    },
    contacts,
  };
}

/**
 * Loaded by the app layout on every page, so a failure must not take the page
 * down: it is logged and the widget simply has nothing to show.
 */
export async function getSpotlightData(
  user: CurrentUser,
  now = new Date(),
): Promise<SpotlightData | null> {
  try {
    return await loadSpotlight(user, now);
  } catch (error: unknown) {
    logger.error("spotlight.load_failed", error);
    return null;
  }
}
