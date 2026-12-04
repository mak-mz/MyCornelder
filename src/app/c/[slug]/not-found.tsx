import { getTranslations } from "next-intl/server";

/**
 * Unknown, withdrawn and switched-off cards all end here, with no hint of which
 * and no link into the intranet (visitors are usually not employees).
 */
export default async function CardNotFound() {
  const t = await getTranslations("cardPublic");
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">{t("unavailableTitle")}</h1>
      <p className="text-muted-foreground mt-2">{t("unavailableDescription")}</p>
    </main>
  );
}
