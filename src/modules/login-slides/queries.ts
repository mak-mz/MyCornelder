import "server-only";
import { db } from "@/lib/db";
import { localize } from "@/modules/translations/service";
import { mediaUrl } from "@/lib/media";

export interface SlideView {
  id: string;
  url: string;
  kind: string;
  title: string | null;
  subtitle: string | null;
  isActive: boolean;
  sortOrder: number;
}

const select = {
  id: true,
  title: true,
  subtitle: true,
  isActive: true,
  sortOrder: true,
  media: { select: { id: true, kind: true } },
} as const;

function toView(slide: {
  id: string;
  title: string | null;
  subtitle: string | null;
  isActive: boolean;
  sortOrder: number;
  media: { id: string; kind: string };
}): SlideView {
  return {
    id: slide.id,
    url: mediaUrl(slide.media.id),
    kind: slide.media.kind,
    title: slide.title,
    subtitle: slide.subtitle,
    isActive: slide.isActive,
    sortOrder: slide.sortOrder,
  };
}

/** Slides shown on the sign-in page (public). */
export async function listActiveSlides(): Promise<SlideView[]> {
  const slides = await db.loginSlide.findMany({
    where: { isActive: true },
    select,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return (await localize("loginSlide", slides)).map(toView);
}

export async function listAllSlides(): Promise<SlideView[]> {
  const slides = await db.loginSlide.findMany({
    select,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return slides.map(toView);
}
