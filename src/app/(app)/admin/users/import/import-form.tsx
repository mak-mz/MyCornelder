"use client";

import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, startTransition, useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import type { ActionResult } from "@/lib/actions";
import { importEmployeesAction } from "@/modules/admin/import/actions";
import type { ImportLine, ImportReport } from "@/modules/admin/import/service";

const initialState: ActionResult<ImportReport> = { ok: false, error: "" };

const ACTION_BADGE: Record<ImportLine["action"], BadgeProps["variant"]> = {
  create: "success",
  update: "info",
  error: "danger",
};

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

/** Builds the credentials file in the browser; it is never stored on the server. */
function downloadCredentials(
  lines: readonly ImportLine[],
  header: readonly string[],
): void {
  const rows = lines
    .filter((line) => line.temporaryPassword)
    .map((line) =>
      [line.email, line.name, line.temporaryPassword ?? ""].map(csvCell).join(","),
    );
  const csv = [header.map(csvCell).join(","), ...rows].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "credenciais-temporarias.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function ReportView({ report }: { report: ImportReport }) {
  const t = useTranslations("admin.import");
  const applied = report.mode === "apply";
  const withPasswords = report.lines.filter((line) => line.temporaryPassword);

  if (report.fileProblem) {
    return (
      <Alert variant="danger">
        {t(`fileProblems.${report.fileProblem}`, {
          columns: report.missingColumns.map((key) => t(`fields.${key}`)).join(", "),
        })}
      </Alert>
    );
  }

  return (
    <section className="space-y-4" aria-live="polite">
      <Alert variant={report.counts.error > 0 ? "warning" : "success"}>
        {t(applied ? "summary.applied" : "summary.preview", report.counts)}
      </Alert>
      {withPasswords.length > 0 ? (
        <div className="border-warning/40 bg-warning-soft flex flex-wrap items-center justify-between gap-3 rounded-md border p-4 text-sm">
          <p>{t("credentialsHint", { count: withPasswords.length })}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadCredentials(report.lines, [
                t("fields.email"),
                t("columns.name"),
                t("columns.password"),
              ])
            }
          >
            <Download aria-hidden="true" />
            {t("downloadCredentials")}
          </Button>
        </div>
      ) : null}
      <Table>
        <TableHead>
          <TableRow>
            <TableHeaderCell>{t("columns.line")}</TableHeaderCell>
            <TableHeaderCell>{t("columns.name")}</TableHeaderCell>
            <TableHeaderCell>{t("columns.result")}</TableHeaderCell>
            <TableHeaderCell>{t("columns.details")}</TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {report.lines.map((line, index) => (
            <TableRow key={`${line.line}-${index}`}>
              <TableCell className="tabular-nums">{line.line}</TableCell>
              <TableCell>
                <span className="font-medium">{line.name || "—"}</span>
                {line.email ? (
                  <p className="text-muted-foreground text-xs">{line.email}</p>
                ) : null}
              </TableCell>
              <TableCell>
                <Badge variant={ACTION_BADGE[line.action]}>
                  {t(`actions.${applied ? "done" : "planned"}.${line.action}`)}
                </Badge>
              </TableCell>
              <TableCell className="text-sm">
                {line.errors.length > 0
                  ? line.errors
                      .map(
                        (error) =>
                          `${t(`fields.${error.field}`)}: ${t(`codes.${error.code}`)}`,
                      )
                      .join(" · ")
                  : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

export function ImportForm() {
  const t = useTranslations("admin.import");
  const [state, formAction, pending] = useActionState(
    importEmployeesAction,
    initialState,
  );

  // Submitting by hand stops React resetting the form, so the chosen file stays
  // selected between "Pré-visualizar" and "Importar".
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => formAction(formData));
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={onSubmit}
        className="border-border bg-surface space-y-4 rounded-lg border p-5"
      >
        <label className="block space-y-2">
          <span className="flex items-center gap-2 text-sm font-medium">
            <FileSpreadsheet className="text-accent size-4" aria-hidden="true" />
            {t("fileLabel")}
          </span>
          <input
            type="file"
            name="file"
            required
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="file:bg-surface-muted file:border-border block w-full text-sm file:mr-3 file:rounded-md file:border file:px-3 file:py-1.5 file:text-sm file:font-medium"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            name="mode"
            value="preview"
            variant="secondary"
            disabled={pending}
          >
            {t("preview")}
          </Button>
          <Button
            type="submit"
            name="mode"
            value="apply"
            disabled={pending}
            aria-busy={pending}
          >
            <Upload aria-hidden="true" />
            {pending ? t("working") : t("apply")}
          </Button>
        </div>
        <p className="text-muted-foreground text-xs">{t("applyHint")}</p>
      </form>
      {!state.ok && state.error ? <Alert variant="danger">{state.error}</Alert> : null}
      {state.ok ? <ReportView report={state.data} /> : null}
    </div>
  );
}
