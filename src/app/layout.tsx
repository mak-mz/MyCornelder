import type { Metadata } from "next";
import { Fira_Sans } from "next/font/google";
import localFont from "next/font/local";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { BusyCursor } from "@/components/layout/busy-cursor";
import "./globals.css";

/** Corporate typeface (licensed; self-hosted from public/fonts/dax). */
const dax = localFont({
  variable: "--font-dax",
  display: "swap",
  src: [
    { path: "../../public/fonts/dax/Dax-Light.ttf", weight: "300", style: "normal" },
    { path: "../../public/fonts/dax/Dax-Regular.ttf", weight: "400", style: "normal" },
    { path: "../../public/fonts/dax/Dax-Italic.otf", weight: "400", style: "italic" },
    { path: "../../public/fonts/dax/Dax-Medium.ttf", weight: "500", style: "normal" },
    {
      path: "../../public/fonts/dax/Dax-MediumItalic.otf",
      weight: "500",
      style: "italic",
    },
    { path: "../../public/fonts/dax/Dax-Bold.otf", weight: "700", style: "normal" },
    { path: "../../public/fonts/dax/Dax-BoldItalic.otf", weight: "700", style: "italic" },
    { path: "../../public/fonts/dax/Dax-Black.ttf", weight: "900", style: "normal" },
  ],
});

/** Approved web fallback for Dax. */
const firaSans = Fira_Sans({
  variable: "--font-fira-sans",
  weight: ["300", "400", "500", "700"],
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("app");
  return {
    title: { default: t("name"), template: `%s · ${t("name")}` },
    description: t("tagline"),
    applicationName: t("name"),
  };
}

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: RootLayoutProps) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${dax.variable} ${firaSans.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          {children}
          {/* Reads the URL to know when navigation ends; Suspense keeps pages dynamic-safe. */}
          <Suspense fallback={null}>
            <BusyCursor />
          </Suspense>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
