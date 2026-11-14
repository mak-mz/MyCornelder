import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PhotoUploader } from "@/components/directory/photo-uploader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { getOwnProfile } from "@/modules/directory/queries";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("user");
  return { title: t("myProfile") };
}

export default async function OwnProfilePage() {
  const user = await requirePermission("profile:update_own");
  const [profile, t, tPhoto] = await Promise.all([
    getOwnProfile(user.id),
    getTranslations("profile"),
    getTranslations("photo"),
  ]);
  if (!profile) notFound();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <Card>
        <CardHeader>
          <CardTitle>{tPhoto("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <PhotoUploader
            userId={user.id}
            displayName={profile.displayName}
            photoUrl={profile.photoUrl}
          />
        </CardContent>
      </Card>
      <ProfileForm profile={profile} />
    </div>
  );
}
