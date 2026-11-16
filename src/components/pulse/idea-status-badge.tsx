import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import type { PulseIdeaStatus } from "@/generated/prisma/enums";

const VARIANTS = {
  SUBMITTED: "neutral",
  UNDER_REVIEW: "info",
  APPROVED: "success",
  IN_PROGRESS: "warning",
  COMPLETED: "success",
  NOT_APPROVED: "danger",
} as const satisfies Record<PulseIdeaStatus, string>;

export function IdeaStatusBadge({ status }: { status: PulseIdeaStatus }) {
  const t = useTranslations("pulse.ideas.status");
  return <Badge variant={VARIANTS[status]}>{t(status)}</Badge>;
}
