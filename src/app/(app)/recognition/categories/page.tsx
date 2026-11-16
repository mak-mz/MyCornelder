import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { listRecognitionCategories } from "@/modules/recognition/queries";
import { CategoryForm } from "./category-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("recognition.categories");
  return { title: t("title") };
}

/** HR manages the recognition categories offered in the form. */
export default async function RecognitionCategoriesPage() {
  await requirePermission("recognition:moderate");
  const [t, tr, categories] = await Promise.all([
    getTranslations("recognition.categories"),
    getTranslations("recognition"),
    listRecognitionCategories({ includeInactive: true }),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/recognition"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tr("title")}
      </Link>
      <PageHeader title={t("title")} description={t("description")} />
      <Card>
        <CardHeader>
          <CardTitle>{t("new")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CategoryForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("existing", { count: categories.length })}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="divide-border divide-y">
            {categories.map((category) => (
              <li key={category.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <CategoryForm category={category} />
                <p className="text-muted-foreground text-xs">
                  {t("uses", { count: category._count.posts })}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
