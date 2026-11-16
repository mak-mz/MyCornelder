import { Award, ShieldCheck, Star, Tags } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { RecognitionCard } from "@/components/recognition/recognition-card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { requirePermission } from "@/lib/auth/principal";
import { parsePageRequest } from "@/lib/pagination";
import { can } from "@/modules/authorization/policy";
import { highlightRecognitionAction } from "@/modules/recognition/actions";
import {
  listApprovedRecognition,
  listRecognitionCategories,
  listOwnPendingRecognition,
  listPendingRecognition,
  listRecipientOptions,
} from "@/modules/recognition/queries";
import { RecognitionForm } from "./recognition-form";

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

interface RecognitionPageProps {
  searchParams: Promise<SearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("recognition") };
}

export default async function RecognitionPage({ searchParams }: RecognitionPageProps) {
  const user = await requirePermission("recognition:view");
  const params = await searchParams;
  const canCreate = can(user.principal, "recognition:create");
  const canModerate = can(user.principal, "recognition:moderate");
  const [t, result, recipients, ownPending, queue, categories] = await Promise.all([
    getTranslations("recognition"),
    listApprovedRecognition(parsePageRequest(params, 12)),
    canCreate ? listRecipientOptions() : Promise.resolve([]),
    canCreate ? listOwnPendingRecognition(user.id) : Promise.resolve([]),
    canModerate ? listPendingRecognition() : Promise.resolve([]),
    canCreate ? listRecognitionCategories() : Promise.resolve([]),
  ]);
  // "Dar os parabéns" from the dashboard links here with the colleague and occasion.
  const congratulate = recipients.find((person) => person.userId === single(params.para));
  const congratulateKind =
    single(params.tipo) === "WORK_ANNIVERSARY" ? "WORK_ANNIVERSARY" : "BIRTHDAY";
  const prefill = congratulate
    ? {
        recipientId: congratulate.userId,
        kind: congratulateKind,
        title: t(
          congratulateKind === "BIRTHDAY" ? "prefill.birthday" : "prefill.anniversary",
          {
            name: congratulate.displayName.split(" ")[0] ?? congratulate.displayName,
          },
        ),
      }
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canModerate ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/recognition/categories"
                className={buttonVariants({ variant: "ghost" })}
              >
                <Tags aria-hidden="true" />
                {t("categories.title")}
              </Link>
              <Link
                href="/recognition/moderate"
                className={buttonVariants({ variant: "secondary" })}
              >
                <ShieldCheck aria-hidden="true" />
                {t("moderate")}
                {queue.length > 0 ? <Badge variant="gold">{queue.length}</Badge> : null}
              </Link>
            </div>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="space-y-4" aria-labelledby="recognition-wall">
          <h2 id="recognition-wall" className="sr-only">
            {t("wall")}
          </h2>
          {result.items.length === 0 ? (
            <EmptyState icon={Award} title={t("empty")} description={t("emptyHint")} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {result.items.map((post) => (
                <RecognitionCard
                  key={post.id}
                  post={post}
                  footer={
                    canModerate ? (
                      <form action={highlightRecognitionAction}>
                        <input type="hidden" name="postId" value={post.id} />
                        <input
                          type="hidden"
                          name="highlighted"
                          value={post.isHighlighted ? "false" : "true"}
                        />
                        <Button type="submit" variant="ghost" size="sm">
                          <Star aria-hidden="true" />
                          {post.isHighlighted ? t("unhighlight") : t("highlight")}
                        </Button>
                      </form>
                    ) : null
                  }
                />
              ))}
            </div>
          )}
          <Pagination meta={result.meta} searchParams={params} />
        </section>

        {canCreate ? (
          <aside className="space-y-6">
            <Card id="reconhecer" className="scroll-mt-28">
              <CardHeader>
                <CardTitle>{t("give")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RecognitionForm
                  recipients={recipients}
                  categories={categories}
                  currentUserId={user.id}
                  prefill={prefill}
                />
              </CardContent>
            </Card>
            {ownPending.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>{t("yourPending")}</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-sm">
                    {ownPending.map((post) => (
                      <li
                        key={post.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{post.title}</span>
                        <Badge
                          variant={post.moderation === "REJECTED" ? "danger" : "warning"}
                        >
                          {t(`moderation.${post.moderation}`)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
