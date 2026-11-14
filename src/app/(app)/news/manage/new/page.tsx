import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth/principal";
import { ROLES } from "@/modules/authorization/permissions";
import { can } from "@/modules/authorization/policy";
import { listDepartmentOptions, listLocationOptions } from "@/modules/directory/queries";
import { canAccessEditorial, manageableDepartmentIds } from "@/modules/news/access";
import { listCategories } from "@/modules/news/queries";
import { ArticleForm } from "../article-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("news");
  return { title: t("newArticle") };
}

export default async function NewArticlePage() {
  const user = await requireUser();
  if (!canAccessEditorial(user.principal)) forbidden();

  const [t, categories, departments, locations] = await Promise.all([
    getTranslations("news"),
    listCategories(),
    listDepartmentOptions(),
    listLocationOptions(),
  ]);
  const restricted = manageableDepartmentIds(user.principal);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("newArticle")} description={t("newArticleDescription")} />
      <ArticleForm
        values={{
          title: "",
          summary: "",
          body: "",
          categoryId: null,
          departmentId: restricted?.[0] ?? user.department?.id ?? null,
          featuredImage: null,
          urgency: "NORMAL",
          isFeatured: false,
          isPinned: false,
          requiresReadConfirm: false,
          allowComments: false,
          allowReactions: false,
          tags: "",
          audience: { mode: "all", departmentIds: [], locationIds: [], roleKeys: [] },
        }}
        categories={categories}
        departments={departments}
        locations={locations}
        roles={Object.entries(ROLES).map(([key, role]) => ({ key, name: role.name }))}
        restrictedDepartmentIds={restricted}
        canPublish={can(user.principal, "news:publish") || restricted !== null}
      />
    </div>
  );
}
