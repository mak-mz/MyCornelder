import Link from "next/link";
import { splitMentions } from "@/modules/pulse/mentions";

interface PostBodyProps {
  body: string;
  /** Real names from the database; a token's own text is never trusted. */
  names: Readonly<Record<string, string>>;
  className?: string;
}

/**
 * Renders user text safely: React escapes every text segment (no HTML is
 * ever injected) and mentions become links to the colleague's profile.
 */
export function PostBody({ body, names, className }: PostBodyProps) {
  return (
    <p className={className ?? "text-sm leading-relaxed break-words whitespace-pre-line"}>
      {splitMentions(body).map((segment, index) => {
        if (segment.type === "text") return <span key={index}>{segment.text}</span>;
        const name = names[segment.userId];
        if (!name) return <span key={index}>@{segment.hint}</span>;
        return (
          <Link
            key={index}
            href={`/directory/${segment.userId}`}
            className="text-primary font-medium hover:underline"
          >
            @{name}
          </Link>
        );
      })}
    </p>
  );
}
