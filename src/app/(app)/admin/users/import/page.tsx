import { ArrowLeft, Download, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { MAX_IMPORT_ROWS } from "@/modules/admin/import/parse";
import { ImportForm } from "./import-form";

/**
 * Large files create one account per row, each with a hashed password. 60 s is
 * the most a Vercel Hobby (free) plan allows; it covers several hundred new
 * accounts per file. Split bigger lists into several files.
 */
export const maxDuration = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.import");
  return { title: t("title") };
}

export default async function ImportEmployeesPage() {
  await requirePermission("employees:manage");
  const [t, tUsers] = await Promise.all([
    getTranslations("admin.import"),
    getTranslations("admin.users"),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href="/admin/users"
        className="text-primary inline-flex items-center gap-1 text-sm hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {tUsers("backToList")}
      </Link>
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <>
            <a
              href="/admin/users/import/template?example=1"
              className={buttonVariants({ variant: "ghost" })}
              download
            >
              <FileSpreadsheet aria-hidden="true" />
              {t("downloadExample")}
            </a>
            <a
              href="/admin/users/import/template"
              className={buttonVariants({ variant: "secondary" })}
              download
            >
              <Download aria-hidden="true" />
              {t("downloadTemplate")}
            </a>
          </>
        }
      />
      <ol className="text-muted-foreground list-decimal space-y-1 pl-5 text-sm">
        <li>{t("steps.template")}</li>
        <li>{t("steps.fill", { max: MAX_IMPORT_ROWS })}</li>
        <li>{t("steps.preview")}</li>
        <li>{t("steps.apply")}</li>
      </ol>
      <ImportForm />
    </div>
  );
}
