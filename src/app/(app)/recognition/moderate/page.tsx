import { Check, ShieldCheck, X } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RecognitionCard } from "@/components/recognition/recognition-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { moderateRecognitionAction } from "@/modules/recognition/actions";
import { listPendingRecognition } from "@/modules/recognition/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("recognition");
  return { title: t("moderate") };
}

export default async function ModerateRecognitionPage() {
  await requirePermission("recognition:moderate");
  const [t, queue] = await Promise.all([
    getTranslations("recognition"),
    listPendingRecognition(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title={t("moderateTitle")} description={t("moderateDescription")} />
      {queue.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t("queueEmpty")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {queue.map((post) => (
            <RecognitionCard
              key={post.id}
              post={post}
              footer={
                <div className="flex gap-2 pt-1">
                  <form action={moderateRecognitionAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <input type="hidden" name="decision" value="APPROVED" />
                    <Button type="submit" variant="accent" size="sm">
                      <Check aria-hidden="true" />
                      {t("approve")}
                    </Button>
                  </form>
                  <form action={moderateRecognitionAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <input type="hidden" name="decision" value="REJECTED" />
                    <Button type="submit" variant="secondary" size="sm">
                      <X aria-hidden="true" />
                      {t("reject")}
                    </Button>
                  </form>
                </div>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
