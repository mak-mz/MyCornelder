"use client";

import { Mail, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/ui/avatar";
import type { ChartPerson } from "@/modules/departments/organogram";

/** Width of the card, in pixels (keep in step with `w-80`). */
const CARD_WIDTH = 320;
/** Gap between the photo and the card, and from the window edge. */
const GAP = 8;
/** Below this much room under the photo, the card opens above it. */
const ROOM_BELOW = 180;

interface Placement {
  top: number;
  left: number;
  above: boolean;
}

/** Where the card goes so it stays inside the window. */
function placeCard(anchor: DOMRect): Placement {
  const maxLeft = window.innerWidth - CARD_WIDTH - GAP;
  const left = Math.max(GAP, Math.min(anchor.left, maxLeft));
  const above = window.innerHeight - anchor.bottom < ROOM_BELOW;
  return { left, above, top: above ? anchor.top - GAP : anchor.bottom + GAP };
}

/**
 * Wraps a person's photo: hovering it opens a card with their name, job title,
 * extension and e-mail. The card is drawn over the page (in a portal) so the
 * boxes of the chart don't clip it. It is extra detail only, everything in it
 * is also on the person's profile, so it needs no keyboard trigger.
 */
export function PersonHoverCard({
  person,
  children,
}: {
  person: ChartPerson;
  children: ReactNode;
}) {
  const t = useTranslations("departments.organogram.card");
  const [placement, setPlacement] = useState<Placement | null>(null);

  return (
    <span
      className="shrink-0"
      onMouseEnter={(event) =>
        setPlacement(placeCard(event.currentTarget.getBoundingClientRect()))
      }
      onMouseLeave={() => setPlacement(null)}
    >
      {children}
      {placement
        ? createPortal(
            <span
              role="tooltip"
              style={{
                top: placement.top,
                left: placement.left,
                transform: placement.above ? "translateY(-100%)" : undefined,
              }}
              className="border-border bg-surface text-foreground pointer-events-none fixed z-50 flex w-80 gap-3 rounded-lg border p-3 text-left text-sm font-normal shadow-lg print:hidden"
            >
              <Avatar name={person.name} src={person.photoUrl} size="lg" />
              <span className="min-w-0 space-y-0.5">
                <span className="block font-semibold">{person.name}</span>
                {person.jobTitle ? (
                  <span className="text-muted-foreground block text-xs">
                    {person.jobTitle}
                  </span>
                ) : null}
                {person.phoneExt ? (
                  <span className="flex items-center gap-1.5 pt-1 text-xs">
                    <Phone className="size-3.5 shrink-0" aria-hidden="true" />
                    {t("extension", { ext: person.phoneExt })}
                  </span>
                ) : null}
                {person.email ? (
                  <span className="flex items-center gap-1.5 text-xs break-all">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    {person.email}
                  </span>
                ) : null}
              </span>
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
