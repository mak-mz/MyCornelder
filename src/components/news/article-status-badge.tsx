import { useTranslations } from "next-intl";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ContentStatus, Urgency } from "@/generated/prisma/enums";

const STATUS_VARIANT: Record<ContentStatus, NonNullable<BadgeProps["variant"]>> = {
  DRAFT: "neutral",
  IN_REVIEW: "warning",
  SCHEDULED: "info",
  PUBLISHED: "success",
  ARCHIVED: "neutral",
};

export function ArticleStatusBadge({ status }: { status: ContentStatus }) {
  const t = useTranslations("news.status");
  return <Badge variant={STATUS_VARIANT[status]}>{t(status)}</Badge>;
}

const URGENCY_VARIANT: Record<Urgency, NonNullable<BadgeProps["variant"]> | null> = {
  NORMAL: null,
  IMPORTANT: "warning",
  URGENT: "danger",
};

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const t = useTranslations("news.urgency");
  const variant = URGENCY_VARIANT[urgency];
  if (!variant) return null;
  return <Badge variant={variant}>{t(urgency)}</Badge>;
}
