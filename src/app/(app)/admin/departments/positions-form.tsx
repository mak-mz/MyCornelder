"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/actions";
import { saveChartNoteAction, savePositionsAction } from "@/modules/admin/actions";
import { ORG_POSITIONS } from "@/modules/departments/organogram";
import {
  CHART_NOTE_MAX_LENGTH,
  type PositionHolderIds,
} from "@/modules/departments/position-holders";

interface PositionsFormProps {
  holders: PositionHolderIds;
  people: { id: string; name: string }[];
}

const initialState: ActionResult = { ok: false, error: "" };

/** Who holds the positions at the top of the org chart. */
export function PositionsForm({ holders, people }: PositionsFormProps) {
  const t = useTranslations("admin.departments.positions");
  const tPositions = useTranslations("departments.organogram.positions");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(savePositionsAction, initialState);

  return (
    <section
      aria-labelledby="positions-title"
      className="border-border bg-surface space-y-4 rounded-lg border p-5"
    >
      <div>
        <h2 id="positions-title" className="text-base font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <form action={formAction} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {ORG_POSITIONS.map((position) => (
            <FormField
              key={position}
              id={`position-${position}`}
              label={tPositions(position)}
            >
              <Select
                id={`position-${position}`}
                name={position}
                defaultValue={holders[position] ?? ""}
              >
                <option value="">{t("vacant")}</option>
                {people.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </Select>
            </FormField>
          ))}
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? tCommon("loading") : tCommon("save")}
          </Button>
        </div>
      </form>
    </section>
  );
}

/** The note shown under the org chart; the admin edits the whole text. */
export function ChartNoteForm({ note }: { note: string }) {
  const t = useTranslations("admin.departments.note");
  const tCommon = useTranslations("common");
  const [state, formAction, pending] = useActionState(saveChartNoteAction, initialState);

  return (
    <section
      aria-labelledby="chart-note-title"
      className="border-border bg-surface space-y-4 rounded-lg border p-5"
    >
      <div>
        <h2 id="chart-note-title" className="text-base font-semibold">
          {t("title")}
        </h2>
        <p className="text-muted-foreground text-sm">{t("description")}</p>
      </div>
      {state.ok ? <Alert variant="success">{t("saved")}</Alert> : null}
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      <form action={formAction} className="space-y-4">
        <FormField id="chart-note" label={t("label")}>
          <Textarea
            id="chart-note"
            name="note"
            rows={4}
            maxLength={CHART_NOTE_MAX_LENGTH}
            defaultValue={note}
          />
        </FormField>
        <div className="flex justify-end">
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? tCommon("loading") : tCommon("save")}
          </Button>
        </div>
      </form>
    </section>
  );
}
