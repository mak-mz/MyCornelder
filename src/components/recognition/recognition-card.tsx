import { Award, Cake, Handshake, PartyPopper, Star, Trophy } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { MediaView } from "@/components/media/media-view";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { RecognitionKind } from "@/generated/prisma/enums";
import { formatDate } from "@/lib/format";
import { profilePhotoUrl } from "@/lib/photos";
import { cn } from "@/lib/utils";
import type { RecognitionRow } from "@/modules/recognition/queries";

const KIND_ICONS: Record<RecognitionKind, typeof Award> = {
  ACHIEVEMENT: Trophy,
  THANK_YOU: Handshake,
  TEAM_MILESTONE: PartyPopper,
  WORK_ANNIVERSARY: Award,
  BIRTHDAY: Cake,
};

interface RecognitionCardProps {
  post: RecognitionRow;
  footer?: ReactNode;
}

export function RecognitionCard({ post, footer }: RecognitionCardProps) {
  const t = useTranslations("recognition");
  const locale = useLocale();
  const Icon = KIND_ICONS[post.kind];
  const recipient = post.recipient?.profile;
  const author = post.author.profile;

  return (
    <article
      className={cn(
        "border-border bg-surface flex flex-col gap-3 rounded-lg border p-5 shadow-xs",
        post.isHighlighted && "border-accent border-2",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="bg-accent/15 text-accent inline-flex size-9 items-center justify-center rounded-full">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <Badge variant="gold">{t(`kinds.${post.kind}`)}</Badge>
        {post.category ? <Badge variant="info">{post.category.name}</Badge> : null}
        {post.isHighlighted ? (
          <Badge variant="accent" className="gap-1">
            <Star className="size-3" aria-hidden="true" />
            {t("highlighted")}
          </Badge>
        ) : null}
      </div>
      <h3 className="text-lg leading-snug font-semibold">{post.title}</h3>
      {recipient ? (
        <div className="flex items-center gap-2">
          <Avatar
            name={recipient.displayName}
            src={profilePhotoUrl(recipient.userId, recipient.photoKey)}
            size="sm"
          />
          <div className="text-sm">
            <Link
              href={`/directory/${recipient.userId}`}
              className="font-medium hover:underline"
            >
              {recipient.displayName}
            </Link>
            {recipient.jobTitle ? (
              <p className="text-muted-foreground text-xs">{recipient.jobTitle}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {post.body ? <p className="text-sm whitespace-pre-line">{post.body}</p> : null}
      {post.image ? (
        <MediaView
          media={post.image}
          alt={post.title}
          className="max-h-80 w-full rounded-md"
        />
      ) : null}
      <p className="text-muted-foreground mt-auto text-xs">
        {author ? t("from", { name: author.displayName }) : null}
        {" · "}
        {formatDate(post.publishedAt ?? post.createdAt, locale)}
      </p>
      {footer}
    </article>
  );
}
