import {
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  IdCard,
  Images,
  KeyRound,
  type LucideIcon,
  Megaphone,
  Newspaper,
  PhoneCall,
  Quote,
  ScrollText,
  SlidersHorizontal,
  Trophy,
  Users,
  Activity,
  UtensilsCrossed,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/ui/page-header";
import { PULSE_ADMIN_PERMISSIONS } from "@/modules/pulse/admin-access";
import { requirePermission } from "@/lib/auth/principal";
import type { PermissionKey } from "@/modules/authorization/permissions";
import { can } from "@/modules/authorization/policy";

interface AdminLink {
  key: string;
  href: string;
  icon: LucideIcon;
  permissions: PermissionKey[];
}

/** Each tile appears when the user holds any of its permissions. */
const LINKS: AdminLink[] = [
  { key: "users", href: "/admin/users", icon: Users, permissions: ["employees:manage"] },
  { key: "roles", href: "/admin/roles", icon: KeyRound, permissions: ["admin:roles"] },
  {
    key: "departments",
    href: "/admin/departments",
    icon: Building2,
    permissions: ["departments:manage"],
  },
  {
    key: "settings",
    href: "/admin/settings",
    icon: SlidersHorizontal,
    permissions: ["admin:settings"],
  },
  {
    key: "loginHero",
    href: "/admin/login-hero",
    icon: Images,
    permissions: ["admin:settings"],
  },
  {
    key: "statements",
    href: "/admin/statements",
    icon: Quote,
    permissions: ["admin:settings"],
  },
  {
    key: "campaigns",
    href: "/admin/campaigns",
    icon: Megaphone,
    permissions: ["admin:settings"],
  },
  {
    key: "onCall",
    href: "/admin/on-call",
    icon: PhoneCall,
    permissions: ["oncall:manage"],
  },
  {
    key: "menu",
    href: "/admin/menu",
    icon: UtensilsCrossed,
    permissions: ["menu:manage"],
  },
  {
    key: "cards",
    href: "/admin/cards",
    icon: IdCard,
    permissions: ["cards:issue"],
  },
  {
    key: "audit",
    href: "/admin/audit",
    icon: ScrollText,
    permissions: ["admin:audit_log"],
  },
  {
    key: "news",
    href: "/news/manage",
    icon: Newspaper,
    permissions: ["news:create", "news:publish", "news:manage_department"],
  },
  {
    key: "documents",
    href: "/documents/manage/new",
    icon: FileText,
    permissions: ["documents:upload", "documents:manage"],
  },
  {
    key: "events",
    href: "/events/manage",
    icon: CalendarDays,
    permissions: ["events:manage", "events:manage_department"],
  },
  {
    key: "services",
    href: "/services/manage",
    icon: Briefcase,
    permissions: ["services:manage"],
  },
  {
    key: "feedback",
    href: "/feedback/review",
    icon: ClipboardCheck,
    permissions: ["feedback:review"],
  },
  {
    key: "recognition",
    href: "/recognition/moderate",
    icon: Award,
    permissions: ["recognition:moderate"],
  },
  {
    key: "pulse",
    href: "/admin/pulse",
    icon: Activity,
    permissions: [...PULSE_ADMIN_PERMISSIONS],
  },
  {
    key: "play",
    href: "/play/admin",
    icon: Trophy,
    permissions: ["play:manage", "play:validate"],
  },
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("admin") };
}

export default async function AdminPage() {
  const user = await requirePermission("admin:access");
  const t = await getTranslations("admin.hub");
  const visible = LINKS.filter((link) =>
    link.permissions.some((key) => can(user.principal, key)),
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("description")} />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <Link
              href={href}
              className="border-border bg-surface hover:border-accent/50 flex h-full items-start gap-3 rounded-lg border p-5 shadow-xs transition-colors"
            >
              <span className="bg-info-soft text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-md">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-semibold">{t(`links.${key}.title`)}</span>
                <span className="text-muted-foreground block text-sm">
                  {t(`links.${key}.description`)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
