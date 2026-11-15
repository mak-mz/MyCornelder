import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Quote, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { TranslationPanel } from "@/components/translations/translation-panel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import {
  deleteStatementAction,
  moveStatementAction,
  toggleStatementAction,
} from "@/modules/statements/actions";
import { listAllStatements } from "@/modules/statements/queries";
import { StatementForm } from "./statement-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.statements");
  return { title: t("title") };
}

interface StatementsPageProps {
  searchParams: Promise<{ editar?: string }>;
}

export default async function StatementsPage({ searchParams }: StatementsPageProps) {
  await requirePermission("admin:settings");
  const [t, statements, { editar }] = await Promise.all([
    getTranslations("admin.statements"),
    listAllStatements(),
    searchParams,
  ]);
  const editing = statements.find((statement) => statement.id === editar) ?? null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="statements-heading" className="space-y-3">
          <h2 id="statements-heading" className="text-base font-semibold">
            {t("count", { count: statements.length })}
          </h2>
          {statements.length === 0 ? (
            <EmptyState icon={Quote} title={t("empty")} description={t("emptyHint")} />
          ) : (
            <ol className="space-y-3">
              {statements.map((statement, position) => (
                <li
                  key={statement.id}
                  className={
                    statement.id === editing?.id
                      ? "border-accent bg-surface rounded-lg border p-4"
                      : "border-border bg-surface rounded-lg border p-4"
                  }
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {position + 1}.
                    </span>
                    <Badge variant="info">{t(`kinds.${statement.kind}`)}</Badge>
                    <span className="font-medium">{statement.title}</span>
                    <Badge variant={statement.isActive ? "success" : "neutral"}>
                      {statement.isActive ? t("visible") : t("hidden")}
                    </Badge>
                  </div>
                  <div className="mt-1 flex gap-3">
                    {statement.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- uploaded media, served by /api/media
                      <img
                        src={statement.imageUrl}
                        alt=""
                        className="border-border h-14 w-20 shrink-0 rounded border object-cover"
                      />
                    ) : null}
                    <p className="text-muted-foreground text-sm">{statement.body}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <form action={moveStatementAction.bind(null, statement.id, -1)}>
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        disabled={position === 0}
                        aria-label={t("moveUp")}
                      >
                        <ArrowUp aria-hidden="true" />
                      </Button>
                    </form>
                    <form action={moveStatementAction.bind(null, statement.id, 1)}>
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        disabled={position === statements.length - 1}
                        aria-label={t("moveDown")}
                      >
                        <ArrowDown aria-hidden="true" />
                      </Button>
                    </form>
                    <Link
                      href={`/admin/statements?editar=${statement.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      <Pencil aria-hidden="true" />
                      {t("edit")}
                    </Link>
                    <form action={toggleStatementAction.bind(null, statement.id)}>
                      <Button type="submit" variant="ghost" size="sm">
                        {statement.isActive ? (
                          <EyeOff aria-hidden="true" />
                        ) : (
                          <Eye aria-hidden="true" />
                        )}
                        {statement.isActive ? t("hide") : t("show")}
                      </Button>
                    </form>
                    <form action={deleteStatementAction.bind(null, statement.id)}>
                      <Button
                        type="submit"
                        variant="ghost"
                        size="sm"
                        className="text-danger"
                      >
                        <Trash2 aria-hidden="true" />
                        {t("delete")}
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className="space-y-6">
          <Card className="h-fit">
            <CardHeader>
              <CardTitle>{editing ? t("editTitle") : t("add")}</CardTitle>
            </CardHeader>
            <CardContent>
              <StatementForm
                values={{
                  id: editing?.id ?? null,
                  kind: editing?.kind ?? "VALUE",
                  title: editing?.title ?? "",
                  body: editing?.body ?? "",
                  mediaId: editing?.mediaId ?? null,
                }}
              />
            </CardContent>
          </Card>
          {editing ? <TranslationPanel type="statement" id={editing.id} /> : null}
        </div>
      </div>
    </div>
  );
}
