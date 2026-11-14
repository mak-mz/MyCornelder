"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const t = useTranslations("errors");

  useEffect(() => {
    // Surfaced in the browser console only; the server logs the full error.
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <EmptyState
        icon={TriangleAlert}
        title={t("genericTitle")}
        description={t("genericDescription")}
        action={
          <Button variant="secondary" onClick={reset}>
            {t("retry")}
          </Button>
        }
      />
    </div>
  );
}
