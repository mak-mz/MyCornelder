import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { localize, nestedRelation } from "@/modules/translations/service";
import type { Principal } from "@/modules/authorization/policy";
import { audienceWhere } from "@/modules/news/audience";

const linkSelect = {
  id: true,
  title: true,
  description: true,
  icon: true,
  url: true,
  isExternal: true,
  sortOrder: true,
  isActive: true,
  category: { select: { id: true, slug: true, name: true, sortOrder: true } },
} satisfies Prisma.ServiceLinkSelect;

export type ServiceLinkRow = Prisma.ServiceLinkGetPayload<{ select: typeof linkSelect }>;

export interface ServiceGroup {
  category: { id: string; slug: string; name: string; sortOrder: number } | null;
  links: ServiceLinkRow[];
}

function groupByCategory(links: ServiceLinkRow[]): ServiceGroup[] {
  const groups = new Map<string, ServiceGroup>();
  for (const link of links) {
    const key = link.category?.id ?? "__none";
    const group = groups.get(key) ?? { category: link.category, links: [] };
    groups.set(key, { ...group, links: [...group.links, link] });
  }
  return [...groups.values()].sort(
    (a, b) => (a.category?.sortOrder ?? 999) - (b.category?.sortOrder ?? 999),
  );
}

/** Active links the principal may see, grouped by category. */
export async function listVisibleServices(principal: Principal): Promise<ServiceGroup[]> {
  const links = await db.serviceLink.findMany({
    where: {
      isActive: true,
      ...audienceWhere(principal, { relation: "visibility", withLocation: false }),
    },
    select: linkSelect,
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
  const localized = await localize("service", links, [
    nestedRelation<ServiceLinkRow, "category">("serviceCategory", "category"),
  ]);
  return groupByCategory(localized);
}

export function listAllServices(): Promise<ServiceLinkRow[]> {
  return db.serviceLink.findMany({
    select: linkSelect,
    orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { title: "asc" }],
  });
}

export function getServiceForEdit(id: string) {
  return db.serviceLink.findUnique({
    where: { id },
    select: {
      ...linkSelect,
      categoryId: true,
      visibility: { select: { type: true, departmentId: true, roleKey: true } },
    },
  });
}

export function listServiceCategories() {
  return db.serviceCategory.findMany({
    select: { id: true, name: true },
    orderBy: { sortOrder: "asc" },
  });
}
