import type { LucideIcon } from 'lucide-react';
import {
  Banknote,
  Bell,
  Briefcase,
  Car,
  CheckCircle2,
  Clock,
  Coffee,
  CreditCard,
  CupSoda,
  Droplet,
  EyeOff,
  Film,
  Flame,
  Gift,
  Heart,
  HelpCircle,
  Home,
  MapPin,
  MessageCircle,
  Moon,
  Music,
  Package,
  PenLine,
  PiggyBank,
  Recycle,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Smile,
  Sparkles,
  Split,
  Store,
  Sun,
  Tag,
  Tv,
  Users,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';
import { inferOptionIconName, type OptionIconName } from './optionIconNames';

const ICON_COMPONENT_MAP: Record<OptionIconName, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  zap: Zap,
  coffee: Coffee,
  utensils: Utensils,
  flame: Flame,
  wallet: Wallet,
  'piggy-bank': PiggyBank,
  'credit-card': CreditCard,
  smartphone: Smartphone,
  'shopping-bag': ShoppingBag,
  tag: Tag,
  sparkles: Sparkles,
  smile: Smile,
  clock: Clock,
  heart: Heart,
  shield: Shield,
  home: Home,
  briefcase: Briefcase,
  'message-circle': MessageCircle,
  tv: Tv,
  film: Film,
  music: Music,
  car: Car,
  recycle: Recycle,
  droplet: Droplet,
  package: Package,
  'help-circle': HelpCircle,
  'check-circle': CheckCircle2,
  sliders: SlidersHorizontal,
  'pen-line': PenLine,
  split: Split,
  banknote: Banknote,
  gift: Gift,
  'cup-soda': CupSoda,
  store: Store,
  users: Users,
  'eye-off': EyeOff,
  bell: Bell,
  'map-pin': MapPin,
};

export function OptionLineIcon({
  name,
  iconName,
  label = '',
  optionIndex = 0,
  className = 'w-[18px] h-[18px]',
  strokeWidth = 2.1,
}: {
  name?: string | null;
  iconName?: string | null;
  label?: string;
  optionIndex?: number;
  className?: string;
  strokeWidth?: number;
}) {
  const resolved = inferOptionIconName(label, name ?? iconName, optionIndex);
  const Icon = ICON_COMPONENT_MAP[resolved] || Sparkles;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}
