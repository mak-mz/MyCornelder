import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LoginCarousel } from "@/components/auth/login-carousel";
import { Brand } from "@/components/layout/brand";
import { listActiveSlides } from "@/modules/login-slides/queries";

interface AuthLayoutProps {
  children: ReactNode;
}

/** Two-panel sign-in layout: brand statement on the left, form on the right. */
export default async function AuthLayout({ children }: AuthLayoutProps) {
  const [t, slides] = await Promise.all([getTranslations("app"), listActiveSlides()]);

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="bg-sidebar relative hidden flex-col justify-between overflow-hidden p-10 text-white lg:flex">
        {slides.length > 0 ? (
          <LoginCarousel
            slides={slides}
            fallbackTitle={t("tagline")}
            fallbackSubtitle={t("slogan")}
          />
        ) : null}
        <Brand withTagline width={240} className="relative" />
        {slides.length === 0 ? (
          <div className="max-w-md space-y-4">
            <p className="text-4xl leading-tight font-semibold tracking-tight">
              {t("tagline")}
            </p>
            <p className="text-sidebar-foreground text-lg">{t("slogan")}</p>
          </div>
        ) : null}
        <p className="text-sidebar-foreground/70 relative text-xs">{t("company")}</p>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md space-y-8">
          <div className="lg:hidden">
            <Brand tone="light" withTagline />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
