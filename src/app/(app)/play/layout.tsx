import type { Metadata } from "next";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { type PlayNavLink, PlayNav } from "@/components/play/play-nav";
import { requirePermission } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { runPlaySweep } from "@/modules/play/sweep";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play");
  return { title: { template: `%s · ${t("name")}`, default: t("name") } };
}

const LINKS: PlayNavLink[] = [
  { key: "overview", href: "/play", exact: true },
  { key: "challenges", href: "/play/challenges" },
  { key: "leaderboard", href: "/play/leaderboard" },
  { key: "achievements", href: "/play/achievements" },
  { key: "progress", href: "/play/progress" },
  { key: "rules", href: "/play/rules" },
];

export default async function PlayLayout({ children }: { children: ReactNode }) {
  const user = await requirePermission("play:view");
  const t = await getTranslations("play");
  const isStaff =
    can(user.principal, "play:manage") || can(user.principal, "play:validate");
  const links = isStaff ? [...LINKS, { key: "admin", href: "/play/admin" }] : LINKS;
  // Lazy, idempotent notices: challenge announcements and deadline reminders.
  after(() => runPlaySweep());

  return (
    <div className="space-y-6">
      <header className="border-accent space-y-0.5 border-l-4 pl-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("name")}</h1>
        <p className="text-muted-foreground text-sm">{t("tagline")}</p>
      </header>
      <PlayNav links={links} label={t("nav.label")} />
      {children}
    </div>
  );
}
