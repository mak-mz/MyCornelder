import { ArrowDown, ArrowUp, Eye, EyeOff, Images, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import {
  deleteSlideAction,
  moveSlideAction,
  toggleSlideAction,
} from "@/modules/login-slides/actions";
import { listAllSlides } from "@/modules/login-slides/queries";
import { SlideForm } from "./slide-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.loginHero");
  return { title: t("title") };
}

export default async function LoginHeroPage() {
  await requirePermission("admin:settings");
  const [t, slides] = await Promise.all([
    getTranslations("admin.loginHero"),
    listAllSlides(),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="slides-heading" className="space-y-3">
          <h2 id="slides-heading" className="text-base font-semibold">
            {t("slides", { count: slides.length })}
          </h2>
          {slides.length === 0 ? (
            <EmptyState icon={Images} title={t("empty")} description={t("emptyHint")} />
          ) : (
            <ol className="space-y-3">
              {slides.map((slide, position) => (
                <li
                  key={slide.id}
                  className="border-border bg-surface flex gap-4 rounded-lg border p-3"
                >
                  <div className="bg-sidebar relative aspect-video w-40 shrink-0 overflow-hidden rounded-md">
                    {slide.kind === "video" ? (
                      <video src={slide.url} muted className="size-full object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- uploaded media
                      <img src={slide.url} alt="" className="size-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {position + 1}.
                      </span>
                      <span className="truncate font-medium">
                        {slide.title ?? t("untitled")}
                      </span>
                      <Badge variant={slide.isActive ? "success" : "neutral"}>
                        {slide.isActive ? t("visible") : t("hidden")}
                      </Badge>
                      {slide.kind === "video" ? <Badge variant="info">WebM</Badge> : null}
                    </div>
                    {slide.subtitle ? (
                      <p className="text-muted-foreground line-clamp-2 text-sm">
                        {slide.subtitle}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-1 pt-1">
                      <form action={moveSlideAction.bind(null, slide.id, -1)}>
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
                      <form action={moveSlideAction.bind(null, slide.id, 1)}>
                        <Button
                          type="submit"
                          variant="ghost"
                          size="sm"
                          disabled={position === slides.length - 1}
                          aria-label={t("moveDown")}
                        >
                          <ArrowDown aria-hidden="true" />
                        </Button>
                      </form>
                      <form action={toggleSlideAction.bind(null, slide.id)}>
                        <Button type="submit" variant="ghost" size="sm">
                          {slide.isActive ? (
                            <EyeOff aria-hidden="true" />
                          ) : (
                            <Eye aria-hidden="true" />
                          )}
                          {slide.isActive ? t("hide") : t("show")}
                        </Button>
                      </form>
                      <form action={deleteSlideAction.bind(null, slide.id)}>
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
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{t("add")}</CardTitle>
          </CardHeader>
          <CardContent>
            <SlideForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
