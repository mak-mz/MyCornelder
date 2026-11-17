import {
  Activity,
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  FileText,
  Home,
  type LucideIcon,
  MessageSquare,
  Newspaper,
  PhoneCall,
  Settings,
  Trophy,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import type { NavLabelKey } from "./nav-items";

/** Icon per navigation key, resolved on the client (components are not serialisable). */
export const NAV_ICONS: Record<NavLabelKey, LucideIcon> = {
  home: Home,
  news: Newspaper,
  pulse: Activity,
  directory: Users,
  documents: FileText,
  events: CalendarDays,
  onCall: PhoneCall,
  menu: UtensilsCrossed,
  departments: Building2,
  services: Briefcase,
  feedback: MessageSquare,
  recognition: Award,
  play: Trophy,
  admin: Settings,
};
