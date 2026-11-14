import { useTranslations } from "next-intl";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { FeedbackStatus } from "@/generated/prisma/enums";

const STATUS_VARIANT: Record<FeedbackStatus, NonNullable<BadgeProps["variant"]>> = {
  RECEIVED: "info",
  UNDER_REVIEW: "warning",
  IN_PROGRESS: "accent",
  RESOLVED: "success",
  CLOSED: "neutral",
};

export function FeedbackStatusBadge({ status }: { status: FeedbackStatus }) {
  const t = useTranslations("feedback.status");
  return <Badge variant={STATUS_VARIANT[status]}>{t(status)}</Badge>;
}
