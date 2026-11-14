import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { getCurrentUser } from "@/lib/auth/principal";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

interface LoginPageProps {
  searchParams: Promise<{ callbackUrl?: string | string[]; passwordChanged?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  // Only a session the DAL accepts counts as signed in (see proxy.ts).
  if (await getCurrentUser()) redirect("/");
  const { callbackUrl, passwordChanged } = await searchParams;
  const t = await getTranslations("auth");
  const target = typeof callbackUrl === "string" ? callbackUrl : "/";

  return (
    <section className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{t("signInTitle")}</h1>
        <p className="text-muted-foreground text-sm">{t("signInSubtitle")}</p>
      </header>
      {passwordChanged ? <Alert variant="success">{t("passwordChanged")}</Alert> : null}
      <LoginForm callbackUrl={target} />
    </section>
  );
}
