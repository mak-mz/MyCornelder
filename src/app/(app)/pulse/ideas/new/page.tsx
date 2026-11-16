import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { requirePermission } from "@/lib/auth/principal";
import { IdeaForm } from "./idea-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("pulse.ideas");
  return { title: t("new") };
}

export default async function NewIdeaPage() {
  await requirePermission("ideas:submit");
  const t = await getTranslations("pulse.ideas");

  return (
    <div className="space-y-4">
      <Link
        href="/pulse/ideas"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t("title")}
      </Link>
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{t("new")}</h2>
        <p className="text-muted-foreground text-sm">{t("newDescription")}</p>
      </div>
      <Card>
        <CardContent className="pt-6">
          <IdeaForm />
        </CardContent>
      </Card>
    </div>
  );
}
