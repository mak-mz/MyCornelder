import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { requireUser } from "@/lib/auth/principal";
import { ChangePasswordForm } from "./change-password-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account");
  return { title: t("title") };
}

export default async function ChangePasswordPage() {
  const user = await requireUser();
  const t = await getTranslations("account");

  return (
    <section className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </header>
      {user.mustChangePassword ? (
        <Alert variant="warning">{t("mustChange")}</Alert>
      ) : null}
      <ChangePasswordForm />
      {!user.mustChangePassword ? (
        <Link
          href="/profile"
          className="text-primary block text-center text-sm hover:underline"
        >
          {t("back")}
        </Link>
      ) : null}
    </section>
  );
}
