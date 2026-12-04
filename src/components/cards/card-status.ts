import type { BadgeProps } from "@/components/ui/badge";
import type { CardStatus } from "@/generated/prisma/enums";

/** Badge colour for each card status, the same on every page. */
export const CARD_STATUS_BADGE: Readonly<Record<CardStatus, BadgeProps["variant"]>> = {
  DRAFT: "neutral",
  ACTIVE: "success",
  SUSPENDED: "warning",
  REVOKED: "danger",
};
