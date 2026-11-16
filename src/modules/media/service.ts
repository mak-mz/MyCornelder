import "server-only";
import { db } from "@/lib/db";
import { ForbiddenError, type Principal, can } from "@/modules/authorization/policy";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { type MediaBox, MediaValidationError, prepareMedia } from "./process";
import { createMediaCache } from "./serving-cache";

/**
 * Where an upload will be used. Each purpose fixes who may upload, the size
 * box for images, whether video is allowed and whether the file is public.
 */
export const MEDIA_PURPOSES = {
  news: {
    anyOf: ["news:create", "news:manage_department"],
    box: { maxWidth: 1600 },
    video: true,
    pdf: false,
    isPublic: false,
  },
  recognition: {
    anyOf: ["recognition:create"],
    box: { maxWidth: 1200 },
    video: false,
    pdf: false,
    isPublic: false,
  },
  loginSlide: {
    anyOf: ["admin:settings"],
    box: { maxWidth: 1920 },
    video: true,
    pdf: false,
    isPublic: true,
  },
  campaign: {
    anyOf: ["admin:settings"],
    box: { maxWidth: 1200 },
    video: true,
    pdf: false,
    isPublic: false,
  },
  statement: {
    anyOf: ["admin:settings"],
    box: { maxWidth: 1200 },
    video: false,
    pdf: false,
    isPublic: false,
  },
  playCover: {
    anyOf: ["play:manage"],
    box: { maxWidth: 1600 },
    video: false,
    pdf: false,
    isPublic: false,
  },
  playEvidence: {
    anyOf: ["play:participate"],
    box: { maxWidth: 1600 },
    video: false,
    pdf: false,
    isPublic: false,
  },
  /** CdM Pulse posts: photos (WebP, max 1600 px for low data use) or one short video. */
  pulse: {
    anyOf: ["pulse:post"],
    box: { maxWidth: 1600 },
    video: true,
    pdf: false,
    isPublic: false,
  },
  /** Photos of an event that has taken place (event gallery). */
  eventGallery: {
    anyOf: ["events:manage", "events:manage_department"],
    box: { maxWidth: 1600 },
    video: false,
    pdf: false,
    isPublic: false,
  },
  /** Attachments of a (named) idea: a photo or a PDF. */
  idea: {
    anyOf: ["ideas:submit"],
    box: { maxWidth: 1600 },
    video: false,
    pdf: true,
    isPublic: false,
  },
  /** Weekly on-call table: a wide image stays readable, or the emailed PDF. */
  onCall: {
    anyOf: ["oncall:manage"],
    box: { maxWidth: 2400, maxHeight: 3200 },
    video: false,
    pdf: true,
    isPublic: false,
  },
} as const satisfies Record<
  string,
  {
    anyOf: readonly PermissionKey[];
    box: MediaBox;
    video: boolean;
    pdf: boolean;
    isPublic: boolean;
  }
>;

export type MediaPurpose = keyof typeof MEDIA_PURPOSES;

export function isMediaPurpose(value: unknown): value is MediaPurpose {
  return typeof value === "string" && value in MEDIA_PURPOSES;
}

const FILE_EXTENSIONS = { image: "webp", video: "webm", pdf: "pdf" } as const;

export interface SavedMedia {
  id: string;
  kind: "image" | "video" | "pdf";
}

export async function saveMedia(
  principal: Principal,
  purpose: MediaPurpose,
  file: File,
): Promise<SavedMedia> {
  const rules = MEDIA_PURPOSES[purpose];
  if (!rules.anyOf.some((permission) => can(principal, permission))) {
    throw new ForbiddenError(rules.anyOf[0]);
  }
  const prepared = await prepareMedia(
    { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type },
    rules.box,
    rules.pdf,
  );
  if (prepared.kind === "video" && !rules.video) throw new MediaValidationError("type");

  const baseName = file.name.replace(/\.[^.]+$/, "") || "media";
  const asset = await db.mediaAsset.create({
    data: {
      kind: prepared.kind,
      data: new Uint8Array(prepared.data),
      mimeType: prepared.mimeType,
      sizeBytes: prepared.data.byteLength,
      width: prepared.width,
      height: prepared.height,
      isPublic: rules.isPublic,
      fileName: `${baseName}.${FILE_EXTENSIONS[prepared.kind]}`,
      uploadedById: principal.userId,
    },
    select: { id: true },
  });
  return { id: asset.id, kind: prepared.kind };
}

export interface ServedMedia {
  data: Uint8Array;
  mimeType: string;
  isPublic: boolean;
}

/** Up to 48 MB of recently served assets per server instance, for 10 minutes. */
const servingCache = createMediaCache<ServedMedia>((media) => media.data.byteLength, {
  maxBytes: 48 * 1024 * 1024,
  ttlMs: 10 * 60 * 1000,
});

async function loadMediaForServing(id: string): Promise<ServedMedia | null> {
  const asset = await db.mediaAsset.findUnique({
    where: { id },
    select: { data: true, mimeType: true, isPublic: true },
  });
  if (!asset?.data) return null;
  return { data: asset.data, mimeType: asset.mimeType, isPublic: asset.isPublic };
}

/** Bytes and serving flags of an asset; repeat requests skip the database. */
export async function getMediaForServing(id: string): Promise<ServedMedia | null> {
  return servingCache.get(id, () => loadMediaForServing(id));
}

/** Kind of each asset, so pages render <img> or <video> correctly. */
export async function mediaKinds(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db.mediaAsset.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, kind: true },
  });
  return new Map(rows.map((row) => [row.id, row.kind]));
}
