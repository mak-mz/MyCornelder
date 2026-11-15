import { ClipboardCheck, ImageIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PlayActionForm } from "@/components/play/action-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { requirePermission } from "@/lib/auth/principal";
import { formatDateTime } from "@/lib/format";
import { reviewSubmissionAction } from "@/modules/play/admin-actions";
import {
  listPendingSubmissions,
  listReviewedSubmissions,
} from "@/modules/play/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("play.nav");
  return { title: t("adminSubmissions") };
}

export default async function SubmissionsPage() {
  const user = await requirePermission("play:validate");
  const [t, locale, pending, reviewed] = await Promise.all([
    getTranslations("play"),
    getLocale(),
    listPendingSubmissions(),
    listReviewedSubmissions(),
  ]);

  return (
    <div className="space-y-6">
      <section aria-labelledby="pending-title" className="space-y-3">
        <h2 id="pending-title" className="text-lg font-semibold">
          {t("admin.submissions.pending", { count: pending.length })}
        </h2>
        {pending.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title={t("admin.submissions.empty")}
            description={t("admin.submissions.emptyHint")}
          />
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {pending.map((item) => (
              <li key={item.id}>
                <Card className="h-full">
                  <CardHeader className="flex-row items-start gap-3">
                    <Avatar name={item.employee} src={item.photoUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate">{item.employee}</CardTitle>
                      <p className="text-muted-foreground text-xs">
                        {item.department ?? "—"} ·{" "}
                        {formatDateTime(item.createdAt, locale)}
                      </p>
                    </div>
                    <Badge variant="info">+{item.challenge.xp} XP</Badge>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Link
                      href={`/play/challenges/${item.challenge.slug}`}
                      className="text-primary text-sm font-medium hover:underline"
                    >
                      {item.challenge.title}
                    </Link>
                    {item.note ? (
                      <p className="text-sm whitespace-pre-line">{item.note}</p>
                    ) : (
                      <p className="text-muted-foreground text-sm">
                        {t("admin.submissions.noNote")}
                      </p>
                    )}
                    {item.evidenceUrl ? (
                      <a
                        href={item.evidenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary inline-flex items-center gap-1 text-sm underline"
                      >
                        <ImageIcon className="size-4" aria-hidden="true" />
                        {t("admin.submissions.evidence")}
                      </a>
                    ) : null}
                    {item.userId === user.id ? (
                      <p className="text-muted-foreground text-sm">
                        {t("errors.own_submission")}
                      </p>
                    ) : (
                      <PlayActionForm
                        action={reviewSubmissionAction}
                        submitLabel={t("admin.submissions.confirm")}
                        size="sm"
                      >
                        <input type="hidden" name="participationId" value={item.id} />
                        <fieldset className="flex flex-wrap gap-4 text-sm">
                          <legend className="sr-only">
                            {t("admin.submissions.decision")}
                          </legend>
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="radio"
                              name="decision"
                              value="APPROVED"
                              defaultChecked
                              className="accent-primary"
                            />
                            {t("admin.submissions.approve")}
                          </label>
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="radio"
                              name="decision"
                              value="REJECTED"
                              className="accent-primary"
                            />
                            {t("admin.submissions.reject")}
                          </label>
                        </fieldset>
                        <FormField
                          id={`note-${item.id}`}
                          label={t("fields.reviewNote")}
                          hint={t("admin.submissions.noteHint")}
                        >
                          <Textarea
                            id={`note-${item.id}`}
                            name="reviewNote"
                            rows={2}
                            maxLength={500}
                          />
                        </FormField>
                      </PlayActionForm>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="reviewed-title" className="space-y-3">
        <h2 id="reviewed-title" className="text-lg font-semibold">
          {t("admin.submissions.reviewed")}
        </h2>
        {reviewed.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("admin.submissions.noneReviewed")}
          </p>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>
                  {t("admin.submissions.columns.employee")}
                </TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">
                  {t("admin.submissions.columns.challenge")}
                </TableHeaderCell>
                <TableHeaderCell>
                  {t("admin.submissions.columns.decision")}
                </TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">
                  {t("admin.submissions.columns.validator")}
                </TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {reviewed.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    {item.employee}
                    <span className="text-muted-foreground block text-xs md:hidden">
                      {item.challenge.title}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {item.challenge.title}
                  </TableCell>
                  <TableCell>
                    <Badge variant={item.status === "APPROVED" ? "success" : "danger"}>
                      {t(`participation.${item.status}`)}
                    </Badge>
                    {item.reviewNote ? (
                      <span className="text-muted-foreground block text-xs">
                        {item.reviewNote}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden lg:table-cell">
                    {item.validator ?? "—"}
                    {item.validatedAt ? (
                      <span className="block text-xs">
                        {formatDateTime(item.validatedAt, locale)}
                      </span>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
