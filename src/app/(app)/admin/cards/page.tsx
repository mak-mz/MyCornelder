import { BarChart3, IdCard, Palette, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ConsentRequestForm } from "@/components/cards/admin/consent-request-form";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import type { CardStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { cardOverview } from "@/modules/cards/admin-queries";
import { cardsEnabled } from "@/modules/cards/route-deps";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("adminCards");
  return { title: t("title") };
}

const STATUSES: readonly CardStatus[] = ["ACTIVE", "DRAFT", "SUSPENDED", "REVOKED"];

interface Tile {
  key: string;
  label: string;
  value: number;
  href: string;
}

export default async function AdminCardsPage() {
  const user = await requirePermission("cards:issue");
  const [t, overview, enabled] = await Promise.all([
    getTranslations("adminCards"),
    cardOverview(),
    cardsEnabled(),
  ]);
  const tiles: Tile[] = [
    ...STATUSES.map((status) => ({
      key: status,
      label: t(`status.${status}`),
      value: overview.byStatus[status],
      href: `/admin/cards/people?status=${status}`,
    })),
    {
      key: "pending",
      label: t("overview.pendingConsent"),
      value: overview.pendingConsent,
      href: "/admin/cards/people?status=PENDING",
    },
    {
      key: "none",
      label: t("overview.withoutCard"),
      value: overview.withoutCard,
      href: "/admin/cards/people?status=NONE",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {enabled ? null : <Alert variant="info">{t("disabledNotice")}</Alert>}

      <ul className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <li key={tile.key}>
            <Link
              href={tile.href}
              className="border-border bg-surface hover:border-accent/50 block h-full rounded-lg border p-4 shadow-xs transition-colors"
            >
              <span className="block text-2xl font-semibold tabular-nums">
                {tile.value}
              </span>
              <span className="text-muted-foreground block text-sm">{tile.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="border-border bg-surface rounded-lg border p-5 shadow-xs">
        <ConsentRequestForm waiting={overview.pendingConsent} />
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <NavTile
          href="/admin/cards/people"
          icon={<IdCard className="size-5" aria-hidden="true" />}
          title={t("overview.people")}
          description={t("overview.peopleDescription")}
        />
        <NavTile
          href="/admin/cards/qr-sheet"
          icon={<Printer className="size-5" aria-hidden="true" />}
          title={t("overview.qrSheet")}
          description={t("overview.qrSheetDescription")}
        />
        {can(user.principal, "cards:manage_templates") ? (
          <NavTile
            href="/admin/cards/templates"
            icon={<Palette className="size-5" aria-hidden="true" />}
            title={t("overview.templates")}
            description={t("overview.templatesDescription")}
          />
        ) : null}
        {can(user.principal, "cards:view_analytics") ? (
          <NavTile
            href="/admin/cards/analytics"
            icon={<BarChart3 className="size-5" aria-hidden="true" />}
            title={t("overview.analytics")}
            description={t("overview.analyticsDescription")}
          />
        ) : null}
      </ul>
    </div>
  );
}

function NavTile(props: {
  href: string;
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <li>
      <Link
        href={props.href}
        className="border-border bg-surface hover:border-accent/50 flex h-full items-start gap-3 rounded-lg border p-5 shadow-xs transition-colors"
      >
        <span className="bg-info-soft text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-md">
          {props.icon}
        </span>
        <span>
          <span className="block font-semibold">{props.title}</span>
          <span className="text-muted-foreground block text-sm">{props.description}</span>
        </span>
      </Link>
    </li>
  );
}
