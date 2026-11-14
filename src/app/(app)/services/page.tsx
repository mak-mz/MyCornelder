import { Briefcase, ExternalLink, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ServiceIcon } from "@/components/services/service-icon";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/lib/auth/principal";
import { can } from "@/modules/authorization/policy";
import { type ServiceLinkRow, listVisibleServices } from "@/modules/services/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("services") };
}

function ServiceTile({ link }: { link: ServiceLinkRow }) {
  const className =
    "border-border bg-surface hover:border-accent/50 focus-visible:border-accent flex h-full items-start gap-3 rounded-lg border p-4 shadow-xs transition-colors";
  const body = (
    <>
      <span className="bg-info-soft text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-md">
        <ServiceIcon name={link.icon} className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-semibold">
          {link.title}
          {link.isExternal ? (
            <ExternalLink className="text-muted-foreground size-3.5" aria-hidden="true" />
          ) : null}
        </span>
        {link.description ? (
          <span className="text-muted-foreground mt-0.5 block text-sm">
            {link.description}
          </span>
        ) : null}
      </span>
    </>
  );
  return link.isExternal ? (
    <a href={link.url} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  ) : (
    <Link href={link.url} className={className}>
      {body}
    </Link>
  );
}

export default async function ServicesPage() {
  const user = await requirePermission("services:view");
  const [groups, t] = await Promise.all([
    listVisibleServices(user.principal),
    getTranslations("services"),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          can(user.principal, "services:manage") ? (
            <Link
              href="/services/manage"
              className={buttonVariants({ variant: "secondary" })}
            >
              <Settings2 aria-hidden="true" />
              {t("manage")}
            </Link>
          ) : null
        }
      />

      {groups.length === 0 ? (
        <EmptyState icon={Briefcase} title={t("empty")} description={t("emptyHint")} />
      ) : (
        groups.map((group) => (
          <section key={group.category?.id ?? "none"} className="space-y-3">
            <h2 className="text-lg font-semibold">
              {group.category?.name ?? t("uncategorised")}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.links.map((link) => (
                <li key={link.id}>
                  <ServiceTile link={link} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
