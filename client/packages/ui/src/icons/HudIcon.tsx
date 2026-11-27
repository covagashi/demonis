import {
  AlertCircle,
  ArrowLeftRight,
  Backpack,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Crown,
  Eye,
  EyeOff,
  Filter,
  Flag,
  Flame,
  Grid2x2,
  Hammer,
  Hash,
  Heart,
  Info,
  Layers,
  type LucideIcon,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Menu,
  MessageSquare,
  PawPrint,
  Plus,
  Power,
  Search,
  Settings,
  Shield,
  SkipForward,
  Smile,
  Sparkles,
  Store,
  Swords,
  Terminal,
  Trash2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from "lucide-react";
import type { ReactElement } from "react";

import styles from "./HudIcon.module.css";

/**
 * Mapa de nombres de icono del HUD y de la interfaz a componentes de Lucide (ISC, trazo 1,75
 * sobre rejilla de 24, sprint 65 T1). Mantiene todos los nombres de `HudIconName` previos.
 */
const ICON_MAP = {
  plus: Plus,
  bag: Backpack,
  star: Sparkles,
  person: User,
  map: MapIcon,
  bookmark: Flag,
  chat: MessageSquare,
  wrench: Wrench,
  sound: Volume2,
  soundOff: VolumeX,
  power: Power,
  menu: Menu,
  potion: Flame,
  friends: Users,
  shield: Shield,
  mount: PawPrint,
  hero: Crown,
  trophy: Trophy,
  book: BookOpen,
  swap: ArrowLeftRight,
  arena: Swords,
  shop: Store,
  heart: Heart,
  console: Terminal,
  gear: Settings,
  fullscreen: Maximize2,
  close: X,
  flag: Flag,
  tactic: Layers,
  grid: Grid2x2,
  info: Info,
  // Nuevos en el sprint 65 (chat tranquilo, combate, menús y diálogos).
  jobs: Hammer,
  search: Search,
  filter: Filter,
  expand: Maximize2,
  trash: Trash2,
  clock: Clock,
  smile: Smile,
  next: SkipForward,
  hash: Hash,
  pin: MapPin,
  alert: AlertCircle,
  check: Check,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  chevronRight: ChevronRight,
  eye: Eye,
  eyeOff: EyeOff,
} satisfies Record<string, LucideIcon>;

export type HudIconName = keyof typeof ICON_MAP;

export interface HudIconProps {
  name: HudIconName;
  className?: string | undefined;
}

/** Icono de trazo uniforme (Lucide 1,75 px, `aria-hidden`); hereda `currentColor`. */
export function HudIcon({ name, className }: HudIconProps): ReactElement {
  const Icon = ICON_MAP[name];
  return (
    <Icon
      className={[styles.icon, className].filter(Boolean).join(" ")}
      strokeWidth={1.75}
      aria-hidden="true"
      focusable="false"
    />
  );
}
