import {
  BookOpen,
  Briefcase,
  CalendarClock,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  HeartPulse,
  Headset,
  Link2,
  type LucideIcon,
  Mail,
  Package,
  ShieldAlert,
  Ship,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

/** Allow-listed icons an administrator can pick for a service link. */
export const SERVICE_ICONS: Record<string, LucideIcon> = {
  link: Link2,
  hr: Users,
  leave: CalendarClock,
  payroll: Wallet,
  benefits: CreditCard,
  it: Headset,
  safety: ShieldAlert,
  health: HeartPulse,
  training: GraduationCap,
  documents: FileText,
  forms: ClipboardList,
  procurement: Package,
  operations: Ship,
  logistics: Truck,
  mail: Mail,
  manual: BookOpen,
  business: Briefcase,
};

export const SERVICE_ICON_KEYS = Object.keys(SERVICE_ICONS);

interface ServiceIconProps {
  name: string | null;
  className?: string;
}

export function ServiceIcon({ name, className }: ServiceIconProps) {
  const Icon = (name && SERVICE_ICONS[name]) || Link2;
  return <Icon className={className} aria-hidden="true" />;
}
