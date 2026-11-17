import { FileText, Pencil, Trash2, UtensilsCrossed } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { toDateInput } from "@/lib/format";
import { maputoToday } from "@/modules/dashboard/queries";
import { deleteMenuAction } from "@/modules/meals/actions";
import { datesBetween } from "@/modules/meals/menu";
import { isMenuReadingEnabled } from "@/modules/meals/menu-reader";
import { type MenuView, getMenu, listMenus } from "@/modules/meals/queries";
import { formatWeekRange, rosterHighlights } from "@/modules/oncall/week";
import { DishesForm } from "./dishes-form";
import { MenuForm, type MenuFormValues } from "./menu-form";

const DAY_MS = 86_400_000;
/** A new menu defaults to the coming Monday–Sunday. */
const WEEK_DAYS = 7;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.menu");
  return { title: t("title") };
}

/** The next Monday (today, if it is Monday), as a UTC date. */
function nextMonday(today: Date): Date {
  const daysAhead = (8 - today.getUTCDay()) % WEEK_DAYS;
  return new Date(today.getTime() + daysAhead * DAY_MS);
}

function formValues(menu: MenuView | null, today: Date): MenuFormValues {
  if (menu) {
    return {
      id: menu.id,
      weekStart: toDateInput(menu.weekStart),
      weekEnd: toDateInput(menu.weekEnd),
      notes: menu.notes ?? "",
      media: { id: menu.mediaId, kind: menu.kind },
    };
  }
  const start = nextMonday(today);
  return {
    weekStart: toDateInput(start),
    weekEnd: toDateInput(new Date(start.getTime() + (WEEK_DAYS - 1) * DAY_MS)),
    notes: "",
    media: null,
  };
}

export default async function AdminMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requirePermission("menu:manage");
  const { edit, saved } = await searchParams;
  const [t, locale, menus, editing] = await Promise.all([
    getTranslations("admin.menu"),
    getLocale(),
    listMenus(),
    edit ? getMenu(edit) : Promise.resolve(null),
  ]);
  const today = maputoToday(new Date());
  const { current, upcoming } = rosterHighlights(menus, today);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      {saved === "menu" ? <Alert variant="success">{t("savedMenu")}</Alert> : null}
      {saved === "dishes" ? <Alert variant="success">{t("savedDishes")}</Alert> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label={t("menus")} className="space-y-3">
          <h2 className="text-lg font-semibold">{t("menus")}</h2>
          {menus.length === 0 ? (
            <EmptyState
              icon={UtensilsCrossed}
              title={t("empty")}
              description={t("emptyHint")}
            />
          ) : (
            menus.map((menu) => (
              <article
                key={menu.id}
                className="border-border bg-surface flex gap-4 rounded-lg border p-4"
              >
                <a
                  href={menu.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-surface-muted flex aspect-video w-28 shrink-0 items-center justify-center overflow-hidden rounded-md"
                >
                  {menu.kind === "pdf" ? (
                    <FileText className="text-accent size-8" aria-label="PDF" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element -- uploaded media
                    <img src={menu.url} alt="" className="size-full object-cover" />
                  )}
                </a>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">
                      {formatWeekRange(menu.weekStart, menu.weekEnd, locale)}
                    </h3>
                    {menu.id === current?.id ? (
                      <Badge variant="success">{t("current")}</Badge>
                    ) : null}
                    {menu.id === upcoming?.id ? (
                      <Badge variant="info">{t("upcoming")}</Badge>
                    ) : null}
                    {menu.menu && menu.menu.days.length > 0 ? (
                      <Badge variant="neutral">
                        {t("read", { days: menu.menu.days.length })}
                      </Badge>
                    ) : (
                      <Badge variant="warning">{t("unread")}</Badge>
                    )}
                  </div>
                  {menu.notes ? (
                    <p className="text-muted-foreground text-xs">{menu.notes}</p>
                  ) : null}
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Link
                      href={`/admin/menu?edit=${menu.id}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      <Pencil aria-hidden="true" />
                      {t("edit")}
                    </Link>
                    <form action={deleteMenuAction.bind(null, menu.id)}>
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
              </article>
            ))
          )}
        </section>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>{editing ? t("editTitle") : t("new")}</CardTitle>
          </CardHeader>
          <CardContent>
            <MenuForm
              values={formValues(editing, today)}
              readingEnabled={isMenuReadingEnabled()}
            />
          </CardContent>
        </Card>
      </div>
      {editing ? (
        <Card id="dishes">
          <CardHeader>
            <CardTitle>
              {t("dishes")} ·{" "}
              {formatWeekRange(editing.weekStart, editing.weekEnd, locale)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DishesForm
              key={`${editing.id}-${editing.mediaId}`}
              menuId={editing.id}
              dates={datesBetween(editing.weekStart, editing.weekEnd)}
              menu={editing.menu}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
