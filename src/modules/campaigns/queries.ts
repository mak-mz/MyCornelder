import "server-only";
import { db } from "@/lib/db";
import { localize } from "@/modules/translations/service";
import { mediaUrl } from "@/lib/media";
import type { CampaignFrequency } from "./schemas";

export interface CampaignView {
  id: string;
  title: string;
  body: string | null;
  media: { url: string; kind: string; id: string } | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  startsAt: Date;
  endsAt: Date | null;
  frequency: CampaignFrequency;
  isActive: boolean;
  /** Changes when the campaign is edited, so an edited pop-up shows again. */
  version: string;
}

const select = {
  id: true,
  title: true,
  body: true,
  ctaLabel: true,
  ctaUrl: true,
  startsAt: true,
  endsAt: true,
  frequency: true,
  isActive: true,
  updatedAt: true,
  media: { select: { id: true, kind: true } },
} as const;

type Row = {
  id: string;
  title: string;
  body: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  startsAt: Date;
  endsAt: Date | null;
  frequency: string;
  isActive: boolean;
  updatedAt: Date;
  media: { id: string; kind: string } | null;
};

function toView(row: Row): CampaignView {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    media: row.media
      ? { id: row.media.id, kind: row.media.kind, url: mediaUrl(row.media.id) }
      : null,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    frequency: row.frequency as CampaignFrequency,
    isActive: row.isActive,
    version: row.updatedAt.getTime().toString(36),
  };
}

/** Campaigns running now, newest first; the dashboard shows the first one due. */
export async function listRunningCampaigns(now = new Date()): Promise<CampaignView[]> {
  const rows = await db.campaign.findMany({
    where: {
      isActive: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select,
    orderBy: { startsAt: "desc" },
    take: 5,
  });
  return (await localize("campaign", rows)).map(toView);
}

export async function listCampaigns(): Promise<CampaignView[]> {
  const rows = await db.campaign.findMany({ select, orderBy: { startsAt: "desc" } });
  return rows.map(toView);
}

export async function getCampaign(id: string): Promise<CampaignView | null> {
  const row = await db.campaign.findUnique({ where: { id }, select });
  return row ? toView(row) : null;
}
