import type { ComponentType } from 'react';
import {
  Activity,
  BarChart2,
  BookOpen,
  Briefcase,
  Car,
  CheckCircle2,
  Compass,
  Cpu,
  Film,
  FlaskConical,
  Globe,
  GraduationCap,
  HeartPulse,
  Landmark,
  Leaf,
  Lightbulb,
  MessageCircle,
  Newspaper,
  Repeat2,
  Scale,
  Settings,
  Shield,
  Sparkles,
  Trophy,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';
import type { SlideBankTypeCode } from './carouselSlides.ts';

type IconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;

export interface TopicVisualMeta {
  Icon: IconComponent;
  shortLabel: string;
  accentBg: string;
  accentText: string;
  ringColor: string;
}

const ONBOARDING_TOPIC_ICON_MAP: Record<string, TopicVisualMeta> = {
  teknologi: {
    Icon: Cpu,
    shortLabel: 'Teknologi',
    accentBg: 'bg-[#E6ECFF] dark:bg-[#232C54]',
    accentText: 'text-[#1D2D6E] dark:text-[#C4CEFF]',
    ringColor: 'ring-[#4F6BFF]',
  },
  keuangan: {
    Icon: Wallet,
    shortLabel: 'Uang',
    accentBg: 'bg-[#FFF5D9] dark:bg-[#3A2F14]',
    accentText: 'text-[#6B4400] dark:text-[#FFE082]',
    ringColor: 'ring-[#E59E00]',
  },
  politik: {
    Icon: Landmark,
    shortLabel: 'Kebijakan',
    accentBg: 'bg-[#ECEEF4] dark:bg-[#272A38]',
    accentText: 'text-[#282D3C] dark:text-[#D5DAE8]',
    ringColor: 'ring-[#5B647D]',
  },
  karir: {
    Icon: Briefcase,
    shortLabel: 'Karier',
    accentBg: 'bg-[#F1ECFF] dark:bg-[#2C224A]',
    accentText: 'text-[#311F6B] dark:text-[#D4C4FF]',
    ringColor: 'ring-[#7C5CFF]',
  },
  kesehatan: {
    Icon: HeartPulse,
    shortLabel: 'Kesehatan',
    accentBg: 'bg-[#E1F7F2] dark:bg-[#143730]',
    accentText: 'text-[#0D4A3B] dark:text-[#9CECE0]',
    ringColor: 'ring-[#169C7B]',
  },
  hiburan: {
    Icon: Film,
    shortLabel: 'Hiburan',
    accentBg: 'bg-[#FCE8F6] dark:bg-[#3E1B35]',
    accentText: 'text-[#661951] dark:text-[#F9C6EE]',
    ringColor: 'ring-[#C944A6]',
  },
  dunia: {
    Icon: Globe,
    shortLabel: 'Dunia',
    accentBg: 'bg-[#E5F2FF] dark:bg-[#162E47]',
    accentText: 'text-[#123D6B] dark:text-[#AED5FF]',
    ringColor: 'ring-[#2B7DE0]',
  },
  'gaya-hidup': {
    Icon: Leaf,
    shortLabel: 'Gaya Hidup',
    accentBg: 'bg-[#FFF0E6] dark:bg-[#3B2316]',
    accentText: 'text-[#612C0C] dark:text-[#FCD5B8]',
    ringColor: 'ring-[#D96B27]',
  },
  sains: {
    Icon: FlaskConical,
    shortLabel: 'Sains',
    accentBg: 'bg-[#E7F4EC] dark:bg-[#163623]',
    accentText: 'text-[#144B2B] dark:text-[#A9E8C1]',
    ringColor: 'ring-[#249452]',
  },
  olahraga: {
    Icon: Trophy,
    shortLabel: 'Olahraga',
    accentBg: 'bg-[#E3F7ED] dark:bg-[#133827]',
    accentText: 'text-[#0E4A2F] dark:text-[#9BE8C5]',
    ringColor: 'ring-[#1A945D]',
  },
  otomotif: {
    Icon: Car,
    shortLabel: 'Otomotif',
    accentBg: 'bg-[#E6ECFF] dark:bg-[#1F294A]',
    accentText: 'text-[#1D2D6E] dark:text-[#BAC8FF]',
    ringColor: 'ring-[#3E5FD9]',
  },
  kuliner: {
    Icon: Utensils,
    shortLabel: 'Kuliner',
    accentBg: 'bg-[#FFF0E6] dark:bg-[#3D2414]',
    accentText: 'text-[#612C0C] dark:text-[#FFD6B5]',
    ringColor: 'ring-[#E0752D]',
  },
};

const CATEGORY_VISUAL_MAP: Record<string, TopicVisualMeta> = {
  'Ekonomi & Keuangan': ONBOARDING_TOPIC_ICON_MAP.keuangan,
  Keuangan: ONBOARDING_TOPIC_ICON_MAP.keuangan,
  'Kerja & Karier': ONBOARDING_TOPIC_ICON_MAP.karir,
  Teknologi: ONBOARDING_TOPIC_ICON_MAP.teknologi,
  Olahraga: ONBOARDING_TOPIC_ICON_MAP.olahraga,
  Hiburan: ONBOARDING_TOPIC_ICON_MAP.hiburan,
  Kesehatan: ONBOARDING_TOPIC_ICON_MAP.kesehatan,
  Pendidikan: {
    Icon: GraduationCap,
    shortLabel: 'Pendidikan',
    accentBg: 'bg-[#E8F1FF] dark:bg-[#192C4B]',
    accentText: 'text-[#16366B] dark:text-[#B8D4FF]',
    ringColor: 'ring-[#2B67C9]',
  },
  'Gaya Hidup': ONBOARDING_TOPIC_ICON_MAP['gaya-hidup'],
  'Sains & Lingkungan': ONBOARDING_TOPIC_ICON_MAP.sains,
  Sains: ONBOARDING_TOPIC_ICON_MAP.sains,
  'Politik & Kebijakan': ONBOARDING_TOPIC_ICON_MAP.politik,
  'Hukum & Kriminal': {
    Icon: Shield,
    shortLabel: 'Hukum',
    accentBg: 'bg-[#F0EEF4] dark:bg-[#292436]',
    accentText: 'text-[#2D263D] dark:text-[#D7D1E6]',
    ringColor: 'ring-[#685C8A]',
  },
  Nasional: {
    Icon: Newspaper,
    shortLabel: 'Nasional',
    accentBg: 'bg-[#FDECEF] dark:bg-[#3D1A22]',
    accentText: 'text-[#691727] dark:text-[#FBB8C5]',
    ringColor: 'ring-[#C93652]',
  },
  Internasional: ONBOARDING_TOPIC_ICON_MAP.dunia,
};

const DEFAULT_VISUAL: TopicVisualMeta = {
  Icon: Activity,
  shortLabel: 'Kabar',
  accentBg: 'bg-[#EEF1FF] dark:bg-[#241A36]',
  accentText: 'text-[#231535] dark:text-[#E6E0F8]',
  ringColor: 'ring-[#7C5CFF]',
};

export function getOnboardingTopicVisual(topicId: string): TopicVisualMeta {
  return ONBOARDING_TOPIC_ICON_MAP[topicId] || DEFAULT_VISUAL;
}

export function getCategoryVisual(
  editorialCategory?: string,
  fallbackCoreCategory?: string
): TopicVisualMeta {
  if (editorialCategory && CATEGORY_VISUAL_MAP[editorialCategory]) {
    return CATEGORY_VISUAL_MAP[editorialCategory];
  }
  if (fallbackCoreCategory && CATEGORY_VISUAL_MAP[fallbackCoreCategory]) {
    return CATEGORY_VISUAL_MAP[fallbackCoreCategory];
  }
  const lower = (editorialCategory || fallbackCoreCategory || '').toLowerCase();
  if (lower.includes('ekonomi') || lower.includes('uang') || lower.includes('keuangan')) {
    return ONBOARDING_TOPIC_ICON_MAP.keuangan;
  }
  if (lower.includes('kerja') || lower.includes('karier') || lower.includes('karir')) {
    return ONBOARDING_TOPIC_ICON_MAP.karir;
  }
  if (lower.includes('tekno')) return ONBOARDING_TOPIC_ICON_MAP.teknologi;
  if (lower.includes('olahraga')) return ONBOARDING_TOPIC_ICON_MAP.olahraga;
  if (lower.includes('hiburan')) return ONBOARDING_TOPIC_ICON_MAP.hiburan;
  if (lower.includes('kesehatan')) return ONBOARDING_TOPIC_ICON_MAP.kesehatan;
  if (lower.includes('pendidikan')) return CATEGORY_VISUAL_MAP.Pendidikan;
  if (lower.includes('sains') || lower.includes('lingkungan')) return ONBOARDING_TOPIC_ICON_MAP.sains;
  if (lower.includes('politik') || lower.includes('kebijakan')) return ONBOARDING_TOPIC_ICON_MAP.politik;
  if (lower.includes('hukum') || lower.includes('kriminal')) return CATEGORY_VISUAL_MAP['Hukum & Kriminal'];
  if (lower.includes('nasional')) return CATEGORY_VISUAL_MAP.Nasional;
  if (lower.includes('internasional') || lower.includes('dunia')) return ONBOARDING_TOPIC_ICON_MAP.dunia;
  return DEFAULT_VISUAL;
}

const SLIDE_BANK_ICON_MAP: Record<SlideBankTypeCode, IconComponent> = {
  A: Lightbulb,
  B: Wallet,
  C: CheckCircle2,
  D: Sparkles,
  E: MessageCircle,
  F: Zap,
  G: BarChart2,
  H: Compass,
  I: Scale,
  J: BookOpen,
  K: Settings,
  L: Repeat2,
  SENSITIVE_FACT: Shield,
};

export function SlideBankIcon({
  code,
  className = 'w-4 h-4',
}: {
  code?: SlideBankTypeCode;
  className?: string;
}) {
  const Icon = (code && SLIDE_BANK_ICON_MAP[code]) || Lightbulb;
  return <Icon className={className} aria-hidden="true" />;
}

export function TopicIcon({
  topicId,
  className = 'w-4 h-4',
}: {
  topicId: string;
  className?: string;
}) {
  const { Icon } = getOnboardingTopicVisual(topicId);
  return <Icon className={className} aria-hidden="true" />;
}

// ============================================================
// KURIOZ DEBATE POLL CATEGORIES (10 DEFAULT CATEGORIES — SVG ONLY)
// ============================================================

export interface DebateCategoryVisualMeta extends TopicVisualMeta {
  gradientClass: string;
}

const DEBATE_CATEGORY_VISUAL_MAP: Record<string, DebateCategoryVisualMeta> = {
  Makanan: {
    Icon: Utensils,
    shortLabel: 'Makanan',
    accentBg: 'bg-[#FFF0E6] dark:bg-[#3B2316]',
    accentText: 'text-[#6E300B] dark:text-[#FFD4B3]',
    ringColor: 'ring-[#E0752D]',
    gradientClass: 'from-[#6B2F12] via-[#3E1C1A] to-[#231535]',
  },
  Uang: {
    Icon: Wallet,
    shortLabel: 'Uang',
    accentBg: 'bg-[#FFF5D9] dark:bg-[#3A2F14]',
    accentText: 'text-[#6B4400] dark:text-[#FFE082]',
    ringColor: 'ring-[#E59E00]',
    gradientClass: 'from-[#5A3E0A] via-[#3A251B] to-[#231535]',
  },
  Kerja: {
    Icon: Briefcase,
    shortLabel: 'Kerja',
    accentBg: 'bg-[#F1ECFF] dark:bg-[#2C224A]',
    accentText: 'text-[#311F6B] dark:text-[#D4C4FF]',
    ringColor: 'ring-[#7C5CFF]',
    gradientClass: 'from-[#362266] via-[#271947] to-[#1A122B]',
  },
  Keluarga: {
    Icon: GraduationCap,
    shortLabel: 'Keluarga',
    accentBg: 'bg-[#E8F1FF] dark:bg-[#192C4B]',
    accentText: 'text-[#16366B] dark:text-[#B8D4FF]',
    ringColor: 'ring-[#2B67C9]',
    gradientClass: 'from-[#1B3A6B] via-[#20274D] to-[#1E1433]',
  },
  Hiburan: {
    Icon: Film,
    shortLabel: 'Hiburan',
    accentBg: 'bg-[#FCE8F6] dark:bg-[#3E1B35]',
    accentText: 'text-[#661951] dark:text-[#F9C6EE]',
    ringColor: 'ring-[#C944A6]',
    gradientClass: 'from-[#611B4E] via-[#3B1840] to-[#231535]',
  },
  Belanja: {
    Icon: BarChart2,
    shortLabel: 'Belanja',
    accentBg: 'bg-[#FFF3DA] dark:bg-[#3A2C12]',
    accentText: 'text-[#6E4500] dark:text-[#FFE29C]',
    ringColor: 'ring-[#D98A16]',
    gradientClass: 'from-[#633C0E] via-[#3E241C] to-[#231535]',
  },
  Keuangan: {
    Icon: Shield,
    shortLabel: 'Keuangan',
    accentBg: 'bg-[#E1F7F2] dark:bg-[#143730]',
    accentText: 'text-[#0D4A3B] dark:text-[#9CECE0]',
    ringColor: 'ring-[#169C7B]',
    gradientClass: 'from-[#104A3D] via-[#172E3B] to-[#231535]',
  },
  Mobilitas: {
    Icon: Car,
    shortLabel: 'Mobilitas',
    accentBg: 'bg-[#E6ECFF] dark:bg-[#1F294A]',
    accentText: 'text-[#1D2D6E] dark:text-[#BAC8FF]',
    ringColor: 'ring-[#3E5FD9]',
    gradientClass: 'from-[#1D316B] via-[#221F4B] to-[#231535]',
  },
  'Gaya Hidup': {
    Icon: Sparkles,
    shortLabel: 'Gaya Hidup',
    accentBg: 'bg-[#F3ECFF] dark:bg-[#2F214A]',
    accentText: 'text-[#3F1F75] dark:text-[#DEC9FF]',
    ringColor: 'ring-[#8B5CF6]',
    gradientClass: 'from-[#442173] via-[#2D1A4D] to-[#1D1230]',
  },
  Brand: {
    Icon: Sparkles,
    shortLabel: 'Gaya Hidup',
    accentBg: 'bg-[#F3ECFF] dark:bg-[#2F214A]',
    accentText: 'text-[#3F1F75] dark:text-[#DEC9FF]',
    ringColor: 'ring-[#8B5CF6]',
    gradientClass: 'from-[#442173] via-[#2D1A4D] to-[#1D1230]',
  },
  Teknologi: {
    Icon: Cpu,
    shortLabel: 'Teknologi',
    accentBg: 'bg-[#E5F2FF] dark:bg-[#162E47]',
    accentText: 'text-[#123D6B] dark:text-[#AED5FF]',
    ringColor: 'ring-[#2B7DE0]',
    gradientClass: 'from-[#143A66] via-[#1C234A] to-[#231535]',
  },
};

export function getDebateCategoryVisual(category: string): DebateCategoryVisualMeta {
  if (DEBATE_CATEGORY_VISUAL_MAP[category]) {
    return DEBATE_CATEGORY_VISUAL_MAP[category];
  }
  const lower = (category || '').toLowerCase();
  if (lower.includes('makan') || lower.includes('kuliner')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Makanan;
  }
  if (lower.includes('keuangan') || lower.includes('proteksi') || lower.includes('uang') || lower.includes('etika')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Keuangan;
  }
  if (lower.includes('kota') || lower.includes('kerja')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Kerja;
  }
  if (lower.includes('didik') || lower.includes('keluarga')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Keluarga;
  }
  if (lower.includes('internet') || lower.includes('hibur')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Hiburan;
  }
  if (lower.includes('harga') || lower.includes('belanja')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Belanja;
  }
  if (lower.includes('mobil')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Mobilitas;
  }
  if (lower.includes('gaya hidup') || lower.includes('nilai') || lower.includes('brand')) {
    return DEBATE_CATEGORY_VISUAL_MAP['Gaya Hidup'];
  }
  if (lower.includes('tekno') || lower.includes('layanan')) {
    return DEBATE_CATEGORY_VISUAL_MAP.Teknologi;
  }
  return {
    ...DEFAULT_VISUAL,
    gradientClass: 'from-[#3B2366] via-[#2B194C] to-[#1A112B]',
  };
}

export function DebateCategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: string;
  className?: string;
}) {
  const { Icon } = getDebateCategoryVisual(category);
  return <Icon className={className} aria-hidden="true" />;
}

export function DebateSlideTypeIcon({
  type,
  className = 'w-3.5 h-3.5',
}: {
  type: 'cover' | 'why_debated' | 'side_a' | 'side_b' | 'side_c' | 'side_d' | 'takeaway' | 'often_forgotten';
  className?: string;
}) {
  switch (type) {
    case 'why_debated':
      return <Scale className={className} aria-hidden="true" />;
    case 'side_a':
      return <MessageCircle className={className} aria-hidden="true" />;
    case 'side_b':
      return <Compass className={className} aria-hidden="true" />;
    case 'side_c':
    case 'side_d':
      return <Repeat2 className={className} aria-hidden="true" />;
    case 'takeaway':
    case 'often_forgotten':
      return <Lightbulb className={className} aria-hidden="true" />;
    default:
      return <Sparkles className={className} aria-hidden="true" />;
  }
}
