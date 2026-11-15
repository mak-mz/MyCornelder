import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TRANSLATABLE, type TranslatableType } from "@/modules/translations/fields";
import { getEditableTranslation } from "@/modules/translations/service";
import { isTranslationEnabled } from "@/modules/translations/translator";
import { TranslationForm } from "./translation-form";

/** "English version" card for an edit page. Renders nothing for unsaved records. */
export async function TranslationPanel({
  type,
  id,
}: {
  type: TranslatableType;
  id: string;
}) {
  const [t, editable] = await Promise.all([
    getTranslations("translation"),
    getEditableTranslation(type, id),
  ]);
  if (!editable) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </CardHeader>
      <CardContent>
        <TranslationForm
          type={type}
          id={id}
          fields={TRANSLATABLE[type]}
          source={editable.source}
          english={editable.english}
          isEdited={editable.isEdited}
          isOutdated={editable.isOutdated}
          enabled={isTranslationEnabled()}
        />
      </CardContent>
    </Card>
  );
}
