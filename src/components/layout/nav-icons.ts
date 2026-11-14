import {
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  Home,
  type LucideIcon,
  MessageSquare,
  Newspaper,
  Settings,
  Users,
} from "lucide-react";
import type { NavLabelKey } from "./nav-items";

/** Icon per navigation key, resolved on the client (components are not serialisable). */
export const NAV_ICONS: Record<NavLabelKey, LucideIcon> = {
  home: Home,
  news: Newspaper,
  directory: Users,
  documents: FileText,
  events: CalendarDays,
  departments: Building2,
  services: Briefcase,
  feedback: MessageSquare,
  recognition: Award,
  admin: Settings,
};
