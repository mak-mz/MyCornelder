"use client";

import { Award, Star } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { RecognitionView } from "@/modules/pulse/feed";

/** The recognition shown inside a CdM Pulse post of kind RECOGNITION. */
export function RecognitionBlock({ recognition }: { recognition: RecognitionView }) {
  const t = useTranslations("recognition");
  const { recipient } = recognition;

  return (
    <div className="border-accent/40 bg-accent/5 space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="bg-accent/15 text-accent inline-flex size-8 items-center justify-center rounded-full">
          <Award className="size-4" aria-hidden="true" />
        </span>
        <Badge variant="gold">{t(`kinds.${recognition.kind}`)}</Badge>
        {recognition.category ? (
          <Badge variant="info">{recognition.category}</Badge>
        ) : null}
        {recognition.isHighlighted ? (
          <Badge variant="accent" className="gap-1">
            <Star className="size-3" aria-hidden="true" />
            {t("highlighted")}
          </Badge>
        ) : null}
      </div>
      <p className="text-base leading-snug font-semibold">{recognition.title}</p>
      {recipient ? (
        <div className="flex items-center gap-2 text-sm">
          <Avatar name={recipient.displayName} src={recipient.photoUrl} size="sm" />
          <span>
            {t("to")}{" "}
            <Link
              href={`/directory/${recipient.userId}`}
              className="font-medium hover:underline"
            >
              {recipient.displayName}
            </Link>
          </span>
        </div>
      ) : null}
      {recognition.body ? (
        <p className="text-sm whitespace-pre-line">{recognition.body}</p>
      ) : null}
    </div>
  );
}
