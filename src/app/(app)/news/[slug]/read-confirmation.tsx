"use client";

import { CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { confirmReadAction } from "@/modules/news/actions";

interface ReadConfirmationProps {
  articleId: string;
  slug: string;
  confirmed: boolean;
}

export function ReadConfirmation({ articleId, slug, confirmed }: ReadConfirmationProps) {
  const t = useTranslations("news.readConfirm");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(confirmed);

  if (done) {
    return (
      <Alert variant="success" title={t("doneTitle")}>
        {t("doneBody")}
      </Alert>
    );
  }

  return (
    <div className="border-warning/30 bg-warning-soft space-y-3 rounded-md border p-4">
      <p className="text-warning text-sm font-semibold">{t("title")}</p>
      <p className="text-sm">{t("body")}</p>
      {error ? <Alert variant="danger">{error}</Alert> : null}
      <Button
        variant="accent"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await confirmReadAction(articleId, slug);
            if (result.ok) setDone(true);
            else setError(result.error);
          })
        }
      >
        <CheckCircle2 aria-hidden="true" />
        {t("button")}
      </Button>
    </div>
  );
}
