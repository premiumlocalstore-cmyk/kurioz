export const AGE_RANGE_OPTIONS = [
  'Di bawah 18',
  '18–24',
  '25–34',
  '35–44',
  '45+',
] as const;

export type AgeRangeOption = (typeof AGE_RANGE_OPTIONS)[number];

/** D3: Rentang usia target konten otomatis */
export const D3_AGE_SEGMENTS = ['18–24', '25–34', '35–44', '45+'] as const;
export type D3AgeSegment = (typeof D3_AGE_SEGMENTS)[number];

/** D3: 7 segmen profesi utama */
export const D3_PROFESSIONS = [
  'Pelajar',
  'Mahasiswa',
  'Karyawan swasta',
  'PNS/BUMN',
  'Wirausaha/UMKM',
  'Freelancer/Kreator',
  'Ibu/Bapak rumah tangga',
] as const;
export type D3Profession = (typeof D3_PROFESSIONS)[number];

/** D9: Opsi Kartu Kenalan pertanyaan kedua ("Kesibukanmu sekarang?") */
export const PROFESSION_OPTIONS = [...D3_PROFESSIONS, 'Lainnya'] as const;
export type ProfessionOption = (typeof PROFESSION_OPTIONS)[number];

export const KENALAN_CONSENT_VERSION = 'kenalan-v2.0';
export const KENALAN_CONSENT_TEXT =
  'Jawaban polling dan profilmu (usia, provinsi, kesibukan, jenis kelamin) kami olah menjadi rangkuman anonim. Rangkuman ini bisa kami bagikan ke mitra brand untuk memahami tren. Kami tidak pernah membagikan data per orang. Kamu bisa mengubah atau menghapus datamu kapan saja.';
export const KENALAN_MIN_VOTES_TRIGGER = 5;
export const KENALAN_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // Maks. 1 kartu per 3 hari
export const KENALAN_PROFESSION_DELAY_MS = 3 * 24 * 60 * 60 * 1000; // 3 hari antar kartu Kenalan
export const KENALAN_MAX_DISMISSALS = 3;

// ==================== ATURAN POIN KURIOZ ====================
export const POINTS_CARD_COMPLETE = 5;
export const MAX_CARD_COMPLETE_PER_DAY = 5;
export const POINTS_ARTICLE_COMPLETE = POINTS_CARD_COMPLETE; // backwards-compat alias
export const POINTS_STREAK_UP = 10;
export const POINTS_POLL_SHARE_OPEN = 5;
export const MAX_POLL_SHARE_OPEN_PER_DAY = 3;
export const POINTS_COMMENT_LIKED = 2;
export const MAX_COMMENT_LIKED_PER_DAY = 10;
export const POINTS_KENALAN_BONUS = 20;
export const POINTS_KENALAN_PROFESSION_BONUS = 20;
export const POINTS_KENALAN_PROVINCE_BONUS = 20;
export const POINTS_KENALAN_GENDER_BONUS = 20;
export const POINTS_SIGNUP_BONUS = 50;
export const POINTS_WEEKLY_POLL_OF_DAY_STREAK = 30;
export const WEEKLY_POLL_OF_DAY_STREAK_DAYS = 7;
export const DAILY_POINTS_CAP = 50;

export const POINTS_NON_MONETARY_DISCLAIMER =
  'Poin tidak bernilai uang dan tidak bisa ditukar uang, pulsa, voucher, atau hadiah fisik.';

export const PANEL_KURIOZ_CONSENT_TEXT =
  'Bersedia diundang ikut polling khusus dari mitra Kurioz. Jawabanmu tetap dilaporkan sebagai rangkuman anonim.';

export const TOPIC_SUGGESTION_MAX_TITLE_CHARS = 80;
export const TOPIC_SUGGESTION_MAX_OPTION_CHARS = 24;
export const TOPIC_SUGGESTION_MAX_REASON_CHARS = 200;
export const TOPIC_SUGGESTION_MAX_PER_WEEK = 3;
export const POINTS_SUGGESTION_PUBLISHED = 50;

export const STREAK_SHIELD_COST = 100;

export interface PointsEarningRuleRow {
  id: string;
  action: string;
  pointsLabel: string;
  limitNote: string;
  isOneTime?: boolean;
}

export const POINTS_EARNING_RULES: PointsEarningRuleRow[] = [
  {
    id: 'card_complete',
    action: 'Selesaikan kartu sampai slide terakhir',
    pointsLabel: '+5',
    limitNote: 'Maks. 5 kartu/hari (1x per kartu)',
  },
  {
    id: 'streak_up',
    action: 'Streak harian (selesaikan ≥ 1 kartu hari itu)',
    pointsLabel: '+10',
    limitNote: '1x per hari',
  },
  {
    id: 'poll_share_open',
    action: 'Hasil dibagikan dibuka perangkat lain yang unik',
    pointsLabel: '+5',
    limitNote: 'Maks. 3x/hari lewat ref link',
  },
  {
    id: 'comment_liked',
    action: 'Komentar disukai akun login lain',
    pointsLabel: '+2',
    limitNote: 'Maks. 10x/hari (beda akun)',
  },
  {
    id: 'weekly_poll_streak',
    action: 'Bonus mingguan Poll Hari Ini 7 hari berturut-turut',
    pointsLabel: '+30',
    limitNote: '1x per siklus 7 hari',
  },
  {
    id: 'kenalan',
    action: 'Jawab tiap pertanyaan Kartu Kenalan',
    pointsLabel: '+20',
    limitNote: 'Sekali per pertanyaan (di luar batas harian)',
    isOneTime: true,
  },
  {
    id: 'signup',
    action: 'Daftar / login pertama kali',
    pointsLabel: '+50',
    limitNote: 'Sekali saja (di luar batas harian)',
    isOneTime: true,
  },
  {
    id: 'suggestion_published',
    action: 'Usulan pollingmu resmi tayang di Kurioz',
    pointsLabel: '+50',
    limitNote: 'Di luar batas harian + badge Pengusul (usulan pertama)',
  },
];

export const POINTS_ZERO_ACTIONS = [
  'Vote polling',
  'Menulis komentar',
  'Sekadar membuka aplikasi',
] as const;

// ==================== LEVEL MEMBERSHIP KURIOZ ====================
export type MembershipLevelId = 'penonton' | 'penimbang' | 'juru_debat' | 'suara_kurioz';

export interface MembershipLevelDefinition {
  id: MembershipLevelId;
  name: string;
  minLifetimePoints: number;
  shortTagline: string;
  perks: string[];
  badgeClasses: string;
  commentBadgeClasses: string;
  accentHex: string;
}

export const MEMBERSHIP_LEVELS: MembershipLevelDefinition[] = [
  {
    id: 'penonton',
    name: 'Penonton',
    minLifetimePoints: 0,
    shortTagline: 'Baru mulai mengikuti opini ringan di Kurioz.',
    perks: ['Kumpulkan poin harian dari menuntaskan kartu, streak, dan berbagi hasil'],
    badgeClasses:
      'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
    commentBadgeClasses: '',
    accentHex: '#78716C',
  },
  {
    id: 'penimbang',
    name: 'Penimbang',
    minLifetimePoints: 200,
    shortTagline: 'Rajin menimbang alasan dari tiap tim.',
    perks: ['Badge level "Penimbang" di samping namamu pada komentar'],
    badgeClasses:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70',
    commentBadgeClasses:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700/60',
    accentHex: '#0284C7',
  },
  {
    id: 'juru_debat',
    name: 'Juru Opini',
    minLifetimePoints: 600,
    shortTagline: 'Ikut membentuk topik polling di Kurioz.',
    perks: [
      'Badge level "Juru Opini" di samping nama pada komentar',
      'Antrean prioritas redaksi saat mengirim usulan polling (maks. 3/minggu)',
      '1 pelindung streak gratis otomatis setiap bulan',
    ],
    badgeClasses:
      'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/70',
    commentBadgeClasses:
      'bg-amber-100 text-amber-900 border-amber-300/80 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700/70',
    accentHex: '#D97706',
  },
  {
    id: 'suara_kurioz',
    name: 'Suara Kurioz',
    minLifetimePoints: 1500,
    shortTagline: 'Anggota inti komunitas polling Kurioz.',
    perks: [
      'Semua keuntungan Penimbang & Juru Opini',
      'Ikut memilih 1 topik Poll Hari Ini minggu depan dari 3 kandidat',
      'Lihat teaser poll besok lebih awal sejak malam sebelumnya',
      'Undangan opt-in eksklusif bergabung ke "Panel Kurioz"',
    ],
    badgeClasses:
      'bg-[#EDE6FF] text-[#4C2FA0] border-[#C8B6FF] dark:bg-[#4C2FA0]/35 dark:text-[#DFD4FF] dark:border-[#7B5CE0]/70',
    commentBadgeClasses:
      'bg-[#EDE6FF] text-[#4C2FA0] border-[#C8B6FF] dark:bg-[#4C2FA0]/45 dark:text-[#E5DCFF] dark:border-[#8B6EF0]/70',
    accentHex: '#6D4CC9',
  },
];

export const MEMBERSHIP_LEVEL_ORDER: MembershipLevelId[] = [
  'penonton',
  'penimbang',
  'juru_debat',
  'suara_kurioz',
];

export function getMembershipLevelById(id?: string | null): MembershipLevelDefinition {
  return MEMBERSHIP_LEVELS.find((l) => l.id === id) || MEMBERSHIP_LEVELS[0];
}

export interface MembershipLevelProgress {
  current: MembershipLevelDefinition;
  next: MembershipLevelDefinition | null;
  lifetimePoints: number;
  pointsToNext: number;
  progressPct: number;
  levelIndex: number;
}

export function getLevelInfo(rawLifetimePoints: number): MembershipLevelProgress {
  const lifetimePoints = Math.max(0, Math.round(Number(rawLifetimePoints) || 0));
  let currentIdx = 0;
  for (let i = MEMBERSHIP_LEVELS.length - 1; i >= 0; i -= 1) {
    if (lifetimePoints >= MEMBERSHIP_LEVELS[i].minLifetimePoints) {
      currentIdx = i;
      break;
    }
  }
  const current = MEMBERSHIP_LEVELS[currentIdx];
  const next = MEMBERSHIP_LEVELS[currentIdx + 1] || null;
  if (!next) {
    return {
      current,
      next: null,
      lifetimePoints,
      pointsToNext: 0,
      progressPct: 100,
      levelIndex: currentIdx,
    };
  }
  const span = Math.max(1, next.minLifetimePoints - current.minLifetimePoints);
  const gained = Math.max(0, lifetimePoints - current.minLifetimePoints);
  const pointsToNext = Math.max(0, next.minLifetimePoints - lifetimePoints);
  const progressPct = Math.max(0, Math.min(100, Math.round((gained / span) * 100)));
  return {
    current,
    next,
    lifetimePoints,
    pointsToNext,
    progressPct,
    levelIndex: currentIdx,
  };
}

export function isAtLeastLevel(
  lifetimePoints: number,
  requiredLevelId: MembershipLevelId
): boolean {
  const req = getMembershipLevelById(requiredLevelId);
  return Math.max(0, Math.round(Number(lifetimePoints) || 0)) >= req.minLifetimePoints;
}

export interface ConsentLogEntry {
  consentedAt: string;
  consentVersion: string;
  consentText: string;
}

export interface PointsHistoryEntry {
  id: string;
  delta: number;
  reason: string;
  kind:
    | 'article_read'
    | 'card_complete'
    | 'streak_up'
    | 'kenalan'
    | 'signup'
    | 'poll_share_open'
    | 'comment_liked'
    | 'weekly_poll_streak'
    | 'suggestion_published'
    | 'monthly_free_shield'
    | 'redeem_shield'
    | 'redeem_badge'
    | 'redeem_accessory'
    | 'redeem_theme';
  timestamp: string;
  bypassedDailyCap?: boolean;
}

// ==================== TOKO POIN KURIOZ ====================
export interface ProfileBadgeItem {
  id: string;
  name: string;
  emoji: string;
  iconKey: 'scale' | 'trending' | 'compass' | 'pengusul';
  cost: number;
  description: string;
  earnOnly?: boolean;
}

export const PENGUSUL_BADGE_ID = 'badge-pengusul';

export const PROFILE_BADGES: ProfileBadgeItem[] = [
  {
    id: 'badge-kritis',
    name: 'Penimbang adil',
    emoji: '',
    iconKey: 'scale',
    cost: 60,
    description: 'Menimbang alasan tiap tim sampai tuntas sebelum menentukan suara.',
  },
  {
    id: 'badge-tren',
    name: 'Pengamat tren',
    emoji: '',
    iconKey: 'trending',
    cost: 70,
    description: 'Rutin mengikuti polling harian dan memantau arah suara warga Kurioz.',
  },
  {
    id: 'badge-fakta',
    name: 'Penjelajah topik',
    emoji: '',
    iconKey: 'compass',
    cost: 80,
    description: 'Aktif menjelajahi polling ringan lintas kategori di Kurioz.',
  },
  {
    id: PENGUSUL_BADGE_ID,
    name: 'Pengusul',
    emoji: '',
    iconKey: 'pengusul',
    cost: 0,
    earnOnly: true,
    description: 'Didapat otomatis saat usulan polling pertamamu resmi tayang di Kurioz.',
  },
];

export interface MascotAccessoryItem {
  id: string;
  name: string;
  slot: 'head' | 'eyewear' | 'neck' | 'handheld';
  cost: number;
  description: string;
  assetUrl: string | null;
  comingSoon: boolean;
}

export const MASCOT_ACCESSORIES: MascotAccessoryItem[] = [
  {
    id: 'acc-glasses-amber',
    name: 'Kacamata penimbang',
    slot: 'eyewear',
    cost: 60,
    description: 'Kacamata bulat amber untuk Valo saat menimbang dua sisi opini.',
    assetUrl: null,
    comingSoon: false,
  },
  {
    id: 'acc-cap-lavender',
    name: 'Topi Juru Opini',
    slot: 'head',
    cost: 90,
    description: 'Topi kasual warna lavender khas komunitas Kurioz.',
    assetUrl: null,
    comingSoon: false,
  },
  {
    id: 'acc-scarf-plum',
    name: 'Syal Suara Kurioz',
    slot: 'neck',
    cost: 140,
    description: 'Syal plum hangat dengan aksen emas untuk maskot Valo.',
    assetUrl: null,
    comingSoon: false,
  },
];

export interface ProfileColorThemeItem {
  id: string;
  name: string;
  cost: number;
  description: string;
  swatchHex: string;
  swatchSecondaryHex: string;
  cardBorderClass: string;
  headerBgClass: string;
  progressBarClass: string;
}

export const PROFILE_COLOR_THEMES: ProfileColorThemeItem[] = [
  {
    id: 'theme-amber',
    name: 'Tim amber hangat',
    cost: 80,
    description: 'Aksen kuning hangat khas Tim A untuk kartu level & profilmu.',
    swatchHex: '#E5A000',
    swatchSecondaryHex: '#FFF3CC',
    cardBorderClass: 'border-amber-300/80 dark:border-amber-600/50',
    headerBgClass:
      'bg-gradient-to-br from-[#FFF9E6] via-[#FFFDF7] to-white dark:from-[#2C220D] dark:via-[#1F1A12] dark:to-[#18181B]',
    progressBarClass: 'bg-amber-500 dark:bg-amber-400',
  },
  {
    id: 'theme-lavender',
    name: 'Tim lavender tenang',
    cost: 80,
    description: 'Aksen ungu lembut khas Tim B untuk tampilan profil yang kalem.',
    swatchHex: '#6D4CC9',
    swatchSecondaryHex: '#EFE9FF',
    cardBorderClass: 'border-[#C8B6FF] dark:border-[#7B5CE0]/60',
    headerBgClass:
      'bg-gradient-to-br from-[#F4EEFF] via-[#FAF8FF] to-white dark:from-[#231B38] dark:via-[#1B1726] dark:to-[#18181B]',
    progressBarClass: 'bg-[#6D4CC9] dark:bg-[#A68BFF]',
  },
  {
    id: 'theme-mint',
    name: 'Tim mint segar',
    cost: 80,
    description: 'Aksen hijau mint khas Tim C untuk profil yang segar & bersih.',
    swatchHex: '#127A6B',
    swatchSecondaryHex: '#E2FAF4',
    cardBorderClass: 'border-emerald-300/80 dark:border-emerald-700/60',
    headerBgClass:
      'bg-gradient-to-br from-[#E6FBF5] via-[#F4FDFB] to-white dark:from-[#0F2A24] dark:via-[#13201E] dark:to-[#18181B]',
    progressBarClass: 'bg-emerald-600 dark:bg-emerald-400',
  },
];

export function getProfileColorThemeById(id?: string | null): ProfileColorThemeItem | null {
  if (!id) return null;
  return PROFILE_COLOR_THEMES.find((t) => t.id === id) || null;
}

// ==================== MEMBERSHIP FEATURE TYPES ====================
export type TopicSuggestionStatus =
  | 'pending'
  | 'reviewing'
  | 'accepted'
  | 'published'
  | 'saved'
  | 'rejected';

export interface TopicSuggestionPublicItem {
  id: string;
  authorNickname: string;
  authorLevelId?: MembershipLevelId;
  isPriority?: boolean;
  category?: string;
  title: string;
  options: string[];
  originalTitle?: string;
  originalOptions?: string[];
  polishedTitle?: string;
  polishedOptions?: string[];
  reason: string;
  status: TopicSuggestionStatus;
  rejectionReason?: string | null;
  weekKey: string;
  createdAt: string;
  updatedAt: string;
  linkedCardId?: string | null;
  publishedCardSlug?: string | null;
  acceptedNotifiedAt?: string | null;
  publishedNotifiedAt?: string | null;
  notifiedAt?: string | null;
}

export interface WeeklyPollCandidateItem {
  id: string;
  title: string;
  category: string;
  description: string;
  voteCount: number;
}

export interface PublishedSuggestionNotification {
  suggestionId: string;
  kind?: 'accepted' | 'published';
  title: string;
  cardSlug: string;
  publishedAt: string;
  read: boolean;
}

export interface TomorrowPollTeaser {
  cardId: string;
  title: string;
  category: string;
  question: string;
  scheduledAt: string | null;
  availableAfterEvening: boolean;
}
