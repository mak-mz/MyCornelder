"use client";

import { ArrowRight, Pause, Phone, PhoneCall, Play } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { monthGrid } from "@/modules/dashboard/calendar";
import type { SpotlightData } from "@/modules/dashboard/spotlight";
import { telHref } from "@/modules/oncall/contacts";
import { prefersReducedMotion } from "@/lib/motion";

const ROTATE_MS = 9000;
/** Contacts that fit in the card; the rest are on /on-call. */
const VISIBLE_CONTACTS = 5;

type SlideKind = "onCall" | "meal" | "campaign" | "calendar" | "emergency";

interface Slide {
  key: string;
  kind: SlideKind;
  title: string;
  content: ReactNode;
}

function OnCallSlide({ onCall }: { onCall: NonNullable<SpotlightData["onCall"]> }) {
  const t = useTranslations("onCall");
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3">
        <span className="bg-accent inline-flex size-10 shrink-0 items-center justify-center rounded-full text-white">
          <PhoneCall className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-white">{t(onCall.when)}</p>
          <p className="text-sm text-white/75">{onCall.range}</p>
          {onCall.isFresh ? (
            <span className="bg-gold text-sidebar mt-1.5 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold">
              {t("new")}
            </span>
          ) : null}
        </div>
      </div>
      <Link
        href="/on-call"
        className="bg-accent hover:bg-accent-hover mt-auto inline-flex h-9 items-center justify-center gap-2 rounded-md text-sm font-semibold text-white"
      >
        {t("view")}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

function MealCourse({ label, dishes }: { label: string; dishes: readonly string[] }) {
  if (dishes.length === 0) return null;
  return (
    <>
      <dt className="text-gold pt-px text-[11px] leading-snug">{label}</dt>
      <dd className="line-clamp-2 text-[13px] leading-snug text-white">
        {dishes.join(" · ")}
      </dd>
    </>
  );
}

/** The viewer's pick for today, alone: the dish and, for a main dish, its sides. */
function ChosenMealSlide({ choice }: { choice: NonNullable<ChosenMealData> }) {
  const t = useTranslations("menu");
  return (
    <div className="flex h-full flex-col">
      <p className="text-gold text-[11px]">
        {t("choice.yours", { option: t(`choice.options.${choice.course}`) })}
      </p>
      <p className="mt-0.5 line-clamp-3 text-base leading-snug text-white">
        {choice.dishes.join(" · ")}
      </p>
      {choice.sides.length > 0 ? (
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5">
          <MealCourse label={t("short.sidesShort")} dishes={choice.sides} />
        </dl>
      ) : null}
      <Link
        href="/menu"
        className="mt-auto inline-flex items-center gap-1 pt-1 text-xs text-white/80 hover:text-white"
      >
        {t("choice.change")}
        <ArrowRight className="size-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

type ChosenMealData = NonNullable<SpotlightData["meal"]>["choice"];

/**
 * Today's whole offer: both main dishes, the sides and the diet dish. Someone
 * who picked a dish sees only their pick.
 */
function MealSlide({ meal }: { meal: NonNullable<SpotlightData["meal"]> }) {
  const t = useTranslations("menu");
  if (meal.choice) return <ChosenMealSlide choice={meal.choice} />;
  return (
    <div className="flex h-full flex-col">
      <dl className="shorter:gap-y-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 overflow-hidden">
        <MealCourse label={t("short.main1")} dishes={meal.main1} />
        <MealCourse label={t("short.main2")} dishes={meal.main2} />
        <MealCourse label={t("short.sidesShort")} dishes={meal.sides} />
        <MealCourse label={t("short.diet")} dishes={meal.diet} />
      </dl>
      <Link
        href="/menu"
        className="mt-auto inline-flex items-center gap-1 pt-1 text-xs text-white/80 hover:text-white"
      >
        {t("viewShort")}
        <ArrowRight className="size-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

function CampaignSlide({ campaign }: { campaign: SpotlightData["campaigns"][number] }) {
  const poster = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media */}
      <img
        src={campaign.imageUrl}
        alt=""
        className="shorter:h-24 h-36 w-full rounded-md bg-white object-cover"
      />
      <p className="mt-2 line-clamp-2 text-sm font-medium text-white">{campaign.title}</p>
    </>
  );
  if (!campaign.href) return <div>{poster}</div>;
  const external = campaign.href.startsWith("http");
  return (
    <a
      href={campaign.href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="block hover:opacity-90"
    >
      {poster}
    </a>
  );
}

function CalendarSlide({ calendar }: { calendar: SpotlightData["calendar"] }) {
  const t = useTranslations("spotlight");
  const { leadingBlanks, days } = monthGrid(calendar.year, calendar.month);
  const eventDays = new Set(calendar.eventDays);

  return (
    <div>
      <div className="grid grid-cols-7 text-center text-[10px] font-medium text-white/50">
        {calendar.weekdays.map((name, i) => (
          <span key={i}>{name}</span>
        ))}
      </div>
      <div className="shorter:mt-0.5 shorter:gap-y-0 mt-1 grid grid-cols-7 gap-y-0.5 text-center text-[11px]">
        {Array.from({ length: leadingBlanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = i + 1;
          const isToday = day === calendar.today;
          const hasEvents = eventDays.has(day);
          return (
            <span
              key={day}
              aria-current={isToday ? "date" : undefined}
              title={hasEvents ? t("eventDay") : undefined}
              className={cn(
                "shorter:size-5 relative mx-auto inline-flex size-6 items-center justify-center rounded-full tabular-nums",
                isToday ? "bg-accent font-semibold text-white" : "text-white/80",
              )}
            >
              {day}
              {hasEvents ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute bottom-0.5 size-1 rounded-full",
                    isToday ? "bg-white" : "bg-gold",
                  )}
                />
              ) : null}
            </span>
          );
        })}
      </div>
      <Link
        href="/events"
        className="shorter:mt-1 mt-1.5 inline-flex items-center gap-1 text-xs text-white/70 hover:text-white"
      >
        {t("openCalendar")}
        <ArrowRight className="size-3" aria-hidden="true" />
      </Link>
    </div>
  );
}

function EmergencySlide({ contacts }: { contacts: SpotlightData["contacts"] }) {
  const t = useTranslations("onCall");
  return (
    <ul className="space-y-0.5">
      {contacts.slice(0, VISIBLE_CONTACTS).map((contact) => (
        <li key={`${contact.label}-${contact.phone}`}>
          <a
            href={telHref(contact.phone)}
            aria-label={t("call", { label: contact.label })}
            className="shorter:py-0.5 -mx-1.5 flex items-center justify-between gap-2 rounded px-1.5 py-1 text-xs hover:bg-white/8"
          >
            <span className="truncate text-white/80">{contact.label}</span>
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-white tabular-nums">
              <Phone className="text-gold size-3" aria-hidden="true" />
              {contact.phone}
            </span>
          </a>
        </li>
      ))}
      {contacts.length > VISIBLE_CONTACTS ? (
        <li>
          <Link href="/on-call" className="text-xs text-white/70 hover:text-white">
            {t("emergency")} →
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

/** The slides that have something to show, the on-call table first. */
function useSlides(data: SpotlightData): Slide[] {
  const t = useTranslations("spotlight");
  return [
    data.onCall
      ? {
          key: "on-call",
          kind: "onCall" as const,
          title: t("onCall"),
          content: <OnCallSlide onCall={data.onCall} />,
        }
      : null,
    data.meal
      ? {
          key: "meal",
          kind: "meal" as const,
          title: t("meal"),
          content: <MealSlide meal={data.meal} />,
        }
      : null,
    ...data.campaigns.map((campaign) => ({
      key: `campaign-${campaign.id}`,
      kind: "campaign" as const,
      title: t("campaign"),
      content: <CampaignSlide campaign={campaign} />,
    })),
    {
      key: "calendar",
      kind: "calendar" as const,
      title: data.calendar.monthLabel,
      content: <CalendarSlide calendar={data.calendar} />,
    },
    data.contacts.length > 0
      ? {
          key: "emergency",
          kind: "emergency" as const,
          title: t("emergency"),
          content: <EmergencySlide contacts={data.contacts} />,
        }
      : null,
  ].filter((slide) => slide !== null);
}

/**
 * Rotating highlights below the menu links (desktop sidebar and mobile
 * drawer): the weekly on-call table, today's canteen dishes, campaign posters, this month's calendar
 * and the emergency numbers. Pauses on hover, on focus, with its pause button
 * and for reduced motion. Hidden only when the desktop sidebar is collapsed.
 */
export function SidebarSpotlight({ data }: { data: SpotlightData }) {
  const t = useTranslations("spotlight");
  const slides = useSlides(data);
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [reduced, setReduced] = useState(false);
  const total = slides.length;
  const paused = hovered || focused || stopped || reduced;

  useEffect(() => {
    const timer = window.setTimeout(() => setReduced(prefersReducedMotion()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (total < 2 || paused) return;
    const timer = window.setTimeout(
      () => setIndex((current) => (current + 1) % total),
      ROTATE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [index, total, paused]);

  const current = slides[index % Math.max(total, 1)];
  if (!current) return null;

  return (
    <section
      aria-label={t("label")}
      aria-roledescription="carousel"
      className="shorter:p-2.5 rounded-lg border border-white/10 bg-white/5 p-3"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className="shorter:mb-1.5 mb-2 flex items-center justify-between gap-2">
        <h2 className="text-accent truncate text-xs font-semibold">{current.title}</h2>
        {total > 1 ? (
          <div className="flex shrink-0 items-center gap-1">
            {slides.map((slide, position) => (
              <button
                key={slide.key}
                type="button"
                onClick={() => setIndex(position)}
                aria-current={position === index}
                aria-label={t("goTo", { title: slide.title })}
                className="group/dot inline-flex size-4 items-center justify-center"
              >
                <span
                  className={cn(
                    "block h-1.5 rounded-full transition-all",
                    position === index
                      ? "bg-accent w-3"
                      : "w-1.5 bg-white/35 group-hover/dot:bg-white/70",
                  )}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setStopped((value) => !value)}
              aria-label={stopped ? t("play") : t("pause")}
              className="ml-0.5 inline-flex size-5 items-center justify-center text-white/60 hover:text-white"
            >
              {stopped ? (
                <Play className="size-3" aria-hidden="true" />
              ) : (
                <Pause className="size-3" aria-hidden="true" />
              )}
            </button>
          </div>
        ) : null}
      </div>
      <div key={current.key} className="mc-fade shorter:h-40 h-[12.5rem]">
        {current.content}
      </div>
    </section>
  );
}
