import {
  Anchor,
  Award,
  BookOpen,
  CalendarCheck,
  Compass,
  Container,
  Crown,
  Droplet,
  Flag,
  Footprints,
  Gem,
  GraduationCap,
  HandHeart,
  HandHelping,
  HardHat,
  HeartPulse,
  Leaf,
  Lightbulb,
  ListChecks,
  type LucideIcon,
  Medal,
  PartyPopper,
  Recycle,
  Rocket,
  Ship,
  ShieldCheck,
  Sprout,
  Star,
  Target,
  Trophy,
  Users,
} from "lucide-react";
import type { PlayIconKey } from "@/modules/play/kinds";
import { cn } from "@/lib/utils";

export const PLAY_ICONS: Record<PlayIconKey, LucideIcon> = {
  award: Award,
  medal: Medal,
  trophy: Trophy,
  crown: Crown,
  star: Star,
  gem: Gem,
  target: Target,
  flag: Flag,
  rocket: Rocket,
  sprout: Sprout,
  compass: Compass,
  users: Users,
  "hand-helping": HandHelping,
  "hand-heart": HandHeart,
  anchor: Anchor,
  ship: Ship,
  container: Container,
  "hard-hat": HardHat,
  "shield-check": ShieldCheck,
  "heart-pulse": HeartPulse,
  droplet: Droplet,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  lightbulb: Lightbulb,
  leaf: Leaf,
  recycle: Recycle,
  "party-popper": PartyPopper,
  footprints: Footprints,
  "calendar-check": CalendarCheck,
  "list-checks": ListChecks,
};

interface PlayIconProps {
  name: string;
  className?: string;
}

/** Icon chosen by administrators for a level, category or badge. */
export function PlayIcon({ name, className }: PlayIconProps) {
  const Icon = PLAY_ICONS[name as PlayIconKey] ?? Award;
  return <Icon className={cn("size-5", className)} aria-hidden="true" />;
}
