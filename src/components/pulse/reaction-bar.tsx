"use client";

import {
  HeartHandshake,
  Lightbulb,
  type LucideIcon,
  PartyPopper,
  ThumbsUp,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { cn } from "@/lib/utils";
import { setReactionAction } from "@/modules/pulse/actions";
import { PULSE_REACTIONS, type PulseReactionKind } from "@/modules/pulse/constants";

const ICONS: Record<PulseReactionKind, LucideIcon> = {
  like: ThumbsUp,
  celebrate: PartyPopper,
  support: HeartHandshake,
  insightful: Lightbulb,
};

interface ReactionState {
  counts: Partial<Record<PulseReactionKind, number>>;
  mine: PulseReactionKind | null;
}

interface ReactionBarProps {
  postId: string;
  counts: Partial<Record<PulseReactionKind, number>>;
  mine: PulseReactionKind | null;
  disabled?: boolean;
}

function apply(state: ReactionState, next: PulseReactionKind | null): ReactionState {
  const counts = { ...state.counts };
  if (state.mine) counts[state.mine] = Math.max(0, (counts[state.mine] ?? 1) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return { counts, mine: next };
}

/** One reaction per person; choosing the same one again removes it. */
export function ReactionBar({ postId, counts, mine, disabled }: ReactionBarProps) {
  const t = useTranslations("pulse.reactions");
  const [, startTransition] = useTransition();
  const [state, setOptimistic] = useOptimistic<ReactionState, PulseReactionKind | null>(
    { counts, mine },
    apply,
  );

  const choose = (kind: PulseReactionKind) => {
    const next = state.mine === kind ? null : kind;
    startTransition(async () => {
      setOptimistic(next);
      await setReactionAction(postId, next ?? "none");
    });
  };

  return (
    <div role="group" aria-label={t("label")} className="flex flex-wrap gap-1">
      {PULSE_REACTIONS.map((kind) => {
        const Icon = ICONS[kind];
        const count = state.counts[kind] ?? 0;
        const active = state.mine === kind;
        return (
          <button
            key={kind}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            title={t(kind)}
            onClick={() => choose(kind)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors disabled:opacity-50 motion-reduce:transition-none",
              active
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t(kind)}</span>
            {count > 0 ? <span aria-label={t("count", { count })}>{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
