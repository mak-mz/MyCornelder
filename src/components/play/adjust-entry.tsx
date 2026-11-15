import { getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { adjustEntryAction } from "@/modules/play/admin-actions";

interface AdjustEntryProps {
  entryId: string;
  points: number;
}

/**
 * Correction of a ledger entry: records a new ADJUSTMENT with who and why.
 * The original entry is never edited. Uses <details>, so it needs no script.
 */
export async function AdjustEntry({ entryId, points }: AdjustEntryProps) {
  const t = await getTranslations("play.admin.adjust");
  return (
    <details className="text-sm">
      <summary className="text-primary cursor-pointer text-xs font-medium">
        {t("open")}
      </summary>
      <div className="mt-2 w-64 max-w-full">
        <PlayActionForm
          action={adjustEntryAction}
          submitLabel={t("submit")}
          size="sm"
          successMessage={t("done")}
        >
          <input type="hidden" name="entryId" value={entryId} />
          <FormField
            id={`adj-points-${entryId}`}
            label={t("points")}
            hint={t("pointsHint")}
          >
            <Input
              id={`adj-points-${entryId}`}
              name="points"
              type="number"
              defaultValue={-points}
              required
            />
          </FormField>
          <FormField id={`adj-reason-${entryId}`} label={t("reason")} required>
            <Input
              id={`adj-reason-${entryId}`}
              name="reason"
              minLength={5}
              maxLength={300}
              required
            />
          </FormField>
        </PlayActionForm>
      </div>
    </details>
  );
}
