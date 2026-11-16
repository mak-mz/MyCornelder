import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PostCard, type Viewer } from "@/components/pulse/post-card";
import { requirePermission } from "@/lib/auth/principal";
import { profilePhotoUrl } from "@/lib/photos";
import { can } from "@/modules/authorization/policy";
import { getPost } from "@/modules/pulse/feed";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.post");
  return { title: t("pageTitle") };
}

/** One post with all its comments; hidden or private posts are a 404. */
export default async function PulsePostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePermission("pulse:view");
  const { id } = await params;
  const [t, post] = await Promise.all([
    getTranslations("pulse.post"),
    getPost(user.principal, id),
  ]);
  if (!post) notFound();
  const viewer: Viewer = {
    userId: user.id,
    displayName: user.displayName,
    photoUrl: profilePhotoUrl(user.id, user.photoKey),
    now: new Date(),
    canPost: can(user.principal, "pulse:post"),
  };
  return (
    <div className="space-y-4">
      <Link
        href="/pulse"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("back")}
      </Link>
      <PostCard post={post} viewer={viewer} full />
    </div>
  );
}
