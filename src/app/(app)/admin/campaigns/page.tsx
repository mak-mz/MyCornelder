import { TranslationPanel } from "@/components/translations/translation-panel";
import { Megaphone, Pencil, Power, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { toMaputoDateTimeLocal } from "@/lib/maputo-time";
import { deleteCampaignAction, toggleCampaignAction } from "@/modules/campaigns/actions";
import {
  type CampaignView,
  getCampaign,
  listCampaigns,
} from "@/modules/campaigns/queries";
import { CampaignForm, type CampaignFormValues } from "./campaign-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.campaigns");
  return { title: t("title") };
}

function status(
  campaign: CampaignView,
  now: Date,
): "running" | "scheduled" | "ended" | "off" {
  if (!campaign.isActive) return "off";
  if (campaign.startsAt > now) return "scheduled";
  if (campaign.endsAt && campaign.endsAt <= now) return "ended";
  return "running";
}

const STATUS_VARIANT = {
  running: "success",
  scheduled: "info",
  ended: "neutral",
  off: "neutral",
} as const;

function formValues(campaign: CampaignView | null): CampaignFormValues {
  return {
    id: campaign?.id,
    title: campaign?.title ?? "",
    body: campaign?.body ?? "",
    media: campaign?.media ? { id: campaign.media.id, kind: campaign.media.kind } : null,
    ctaLabel: campaign?.ctaLabel ?? "",
    ctaUrl: campaign?.ctaUrl ?? "",
    startsAt: toMaputoDateTimeLocal(campaign?.startsAt ?? new Date()),
    endsAt: toMaputoDateTimeLocal(campaign?.endsAt),
    frequency: campaign?.frequency ?? "daily",
    isActive: campaign?.isActive ?? true,
  };
}

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requirePermission("admin:settings");
  const { edit, saved } = await searchParams;
  const [t, locale, campaigns, editing] = await Promise.all([
    getTranslations("admin.campaigns"),
    getLocale(),
    listCampaigns(),
    edit ? getCampaign(edit) : Promise.resolve(null),
  ]);
  const now = new Date();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {saved ? <Alert variant="success">{t("saved")}</Alert> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label={t("title")} className="space-y-3">
          {campaigns.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title={t("empty")}
              description={t("emptyHint")}
            />
          ) : (
            campaigns.map((campaign) => {
              const state = status(campaign, now);
              return (
                <article
                  key={campaign.id}
                  className="border-border bg-surface flex gap-4 rounded-lg border p-4"
                >
                  {campaign.media ? (
                    <div className="bg-sidebar aspect-video w-32 shrink-0 overflow-hidden rounded-md">
                      {campaign.media.kind === "video" ? (
                        <video
                          src={campaign.media.url}
                          muted
                          className="size-full object-cover"
                        />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element -- uploaded media
                        <img
                          src={campaign.media.url}
                          alt=""
                          className="size-full object-cover"
                        />
                      )}
                    </div>
                  ) : null}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{campaign.title}</h2>
                      <Badge variant={STATUS_VARIANT[state]}>
                        {t(`status.${state}`)}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(campaign.startsAt, locale)}
                      {campaign.endsAt
                        ? ` → ${formatDateTime(campaign.endsAt, locale)}`
                        : ""}
                      {" · "}
                      {t(`frequencies.${campaign.frequency}`)}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      <Link
                        href={`/admin/campaigns?edit=${campaign.id}`}
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                      >
                        <Pencil aria-hidden="true" />
                        {t("edit")}
                      </Link>
                      <form action={toggleCampaignAction.bind(null, campaign.id)}>
                        <Button type="submit" variant="ghost" size="sm">
                          <Power aria-hidden="true" />
                          {campaign.isActive ? t("deactivate") : t("activate")}
                        </Button>
                      </form>
                      <form action={deleteCampaignAction.bind(null, campaign.id)}>
                        <Button
                          type="submit"
                          variant="ghost"
                          size="sm"
                          className="text-danger"
                        >
                          <Trash2 aria-hidden="true" />
                          {t("delete")}
                        </Button>
                      </form>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? t("editTitle") : t("new")}</CardTitle>
          </CardHeader>
          <CardContent>
            <CampaignForm values={formValues(editing)} />
          </CardContent>
        </Card>
        {editing ? (
          <div className="lg:col-start-2">
            <TranslationPanel type="campaign" id={editing.id} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
