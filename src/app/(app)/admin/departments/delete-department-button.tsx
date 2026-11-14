"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { deleteDepartmentAction } from "@/modules/admin/actions";

interface DeleteDepartmentButtonProps {
  departmentId: string;
  name: string;
  memberCount: number;
}

export function DeleteDepartmentButton({
  departmentId,
  name,
  memberCount,
}: DeleteDepartmentButtonProps) {
  const t = useTranslations("admin.departments.delete");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-sm">{t("hint", { count: memberCount })}</p>
      <Button
        type="button"
        variant="danger"
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          if (!window.confirm(t("confirm", { name }))) return;
          startTransition(async () => {
            const result = await deleteDepartmentAction(departmentId);
            if (result && !result.ok) setError(result.error);
          });
        }}
      >
        <Trash2 aria-hidden="true" />
        {t("submit")}
      </Button>
      {error ? <Alert variant="danger">{error}</Alert> : null}
    </div>
  );
}
