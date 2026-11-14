import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

interface MediaViewProps {
  media: { id: string; kind: string };
  /** Describes the image for screen readers; empty when purely decorative. */
  alt?: string;
  className?: string;
  /** Video plays inline with controls; set false for silent looping previews. */
  controls?: boolean;
}

/** An uploaded WebP image or WebM video. */
export function MediaView({
  media,
  alt = "",
  className,
  controls = true,
}: MediaViewProps) {
  if (media.kind === "video") {
    return (
      <video
        src={mediaUrl(media.id)}
        controls={controls}
        muted={!controls}
        loop={!controls}
        autoPlay={!controls}
        playsInline
        preload="metadata"
        className={cn("bg-black object-cover", className)}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
    <img
      src={mediaUrl(media.id)}
      alt={alt}
      loading="lazy"
      className={cn("object-cover", className)}
    />
  );
}
