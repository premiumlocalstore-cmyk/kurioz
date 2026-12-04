export type CoreCategory =
  | 'Teknologi'
  | 'Keuangan'
  | 'Kesehatan'
  | 'Sains'
  | 'Gaya Hidup';

export const CORE_CATEGORIES: CoreCategory[] = [
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
];

export interface OnboardingTopic {
  id: string;
  emoji: string;
  label: string;
  mappedCategory: CoreCategory;
  shortHint: string;
}

export const ONBOARDING_TOPICS: OnboardingTopic[] = [
  { id: 'teknologi', emoji: '⚡', label: 'Teknologi & AI', mappedCategory: 'Teknologi', shortHint: 'Gadget, AI, & aplikasi harian' },
  { id: 'keuangan', emoji: '💸', label: 'Uang & Bisnis', mappedCategory: 'Keuangan', shortHint: 'Gaji, tabungan, & ekonomi' },
  { id: 'politik', emoji: '🏛️', label: 'Politik & Kebijakan', mappedCategory: 'Keuangan', shortHint: 'Kebijakan publik & aturan baru' },
  { id: 'karir', emoji: '💼', label: 'Kerja & Karir', mappedCategory: 'Keuangan', shortHint: 'Dunia kerja, skill, & produktivitas' },
  { id: 'kesehatan', emoji: '🧠', label: 'Kesehatan Mental', mappedCategory: 'Kesehatan', shortHint: 'Pikiran, tidur, & keseimbangan hidup' },
  { id: 'hiburan', emoji: '🎬', label: 'Hiburan & Pop Culture', mappedCategory: 'Gaya Hidup', shortHint: 'Musik, film, & tren budaya' },
  { id: 'dunia', emoji: '🌍', label: 'Kabar Dunia', mappedCategory: 'Sains', shortHint: 'Isu global & peristiwa internasional' },
  { id: 'gaya-hidup', emoji: '🌱', label: 'Gaya Hidup', mappedCategory: 'Gaya Hidup', shortHint: 'Kota, kebiasaan, & keseharian' },
  { id: 'sains', emoji: '🔬', label: 'Sains & Iklim', mappedCategory: 'Sains', shortHint: 'Alam, iklim, & antariksa' },
  { id: 'olahraga', emoji: '⚽', label: 'Olahraga', mappedCategory: 'Kesehatan', shortHint: 'Sepak bola, lari, & kebugaran' },
  { id: 'otomotif', emoji: '🚗', label: 'Otomotif', mappedCategory: 'Teknologi', shortHint: 'Kendaraan listrik & mobilitas' },
  { id: 'kuliner', emoji: '🍜', label: 'Kuliner & Tren', mappedCategory: 'Gaya Hidup', shortHint: 'Makanan hits, kopi, & tren lokal' },
];

export interface CarouselSlide {
  role?: 'cover' | 'content' | 'closing';
  slideType?:
    | 'A'
    | 'B'
    | 'C'
    | 'D'
    | 'E'
    | 'F'
    | 'G'
    | 'H'
    | 'I'
    | 'J'
    | 'K'
    | 'L'
    | 'SENSITIVE_FACT';
  badge: string;
  heading: string;
  caption: string;
  bullets?: string[];
  imageUrl?: string;
  sourceName?: string;
  creditLabel?: string;
  needsAdminInput?: boolean;
}

export type PollTypeCode =
  | 'PILIH_AB'
  | 'PREDIKSI'
  | 'PENGALAMAN'
  | 'NIAT'
  | 'MITOS_FAKTA';

export type ArticleCoverType = 'angka' | 'ilustrasi' | 'pertanyaan';

export interface ArticleCoverConfig {
  type: ArticleCoverType;
  /** COVER ANGKA: e.g. "Rp9.000/kg" */
  statValue?: string;
  bigNumber?: string;
  /** COVER ANGKA: 1-line context max 10 words */
  statContext?: string;
  contextLine?: string;
  /** COVER ILUSTRASI KHUSUS: generated image URL */
  illustrationUrl?: string;
  imageUrl?: string;
  /** COVER ILUSTRASI KHUSUS: hook title max 8 words overlaid below image */
  hookTitle?: string;
  hook?: string;
  /** COVER PERTANYAAN POLL: large poll question + option chips */
  questionText?: string;
  pollQuestion?: string;
  optionChips?: string[];
  pollOptions?: string[];
  /** Official media source attribution */
  sourceLabel?: string;
}

export interface ArticlePollOption {
  id: string;
  label: string;
  emoji?: string;
  initialVotes: number;
}

export interface ArticlePoll {
  question: string;
  format?: 'chips' | 'emoji';
  kind?: 'opinion' | 'helpful' | 'fact-quiz';
  pollType?: PollTypeCode;
  correctOptionId?: string;
  /** Bagian 7: 1-2 sentence explanation shown after voting on MITOS/FAKTA */
  explanation?: string;
  options: ArticlePollOption[];
}

export interface CuratedArticle {
  id: string;
  slug?: string;
  category: CoreCategory;
  editorialCategory?: string;
  title: string;
  readMinutes: number;
  publishedLabel: string;
  publishedAt?: string;
  trendingScore: number;
  imageUrl: string;
  imageAlt: string;
  /** Bagian 4: Content-driven cover configuration (angka / ilustrasi / pertanyaan) */
  cover?: ArticleCoverConfig;
  sourceName: string;
  shortName?: string;
  sourceUrl: string;
  instagramHandle?: string;
  instagramPostUrl?: string;
  factCheckUrl?: string | null;
  factCheckMediaName?: string | null;
  intinya: [string, string, string];
  paragraphs: string[];
  carouselSlides?: CarouselSlide[];
  poll: ArticlePoll;
  pollType?: PollTypeCode;
  offlineSimple: {
    ringkasan3Kalimat: [string, string, string];
    kamusKecil: Array<{ istilah: string; artiSingkat: string }>;
    poinPraktis: string;
  };
  initialLikes: number;
  tags?: string[];
  whyImportant?: string;
  contentKind?: 'berita' | 'explainer' | 'edukasi';
  contentType?: 'berita' | 'edukasi';
  targetUsia?: string[];
  targetProfesi?: string[];
  tagMinat?: string[];
  sources?: Array<{ name: string; url: string }>;
  curationLabel?: 'Diringkas AI' | 'Dikurasi redaksi';
  /** Bagian 7: True ONLY when an admin actually approved this content in Review */
  adminReviewed?: boolean;
  /** Bagian 6: Marked as Poll Hari Ini (pinned #1 for all users) */
  isPollOfTheDay?: boolean;
  /** Bagian 6: Server-computed metrics for Top 10 ranking */
  impressions?: number;
  voteCount?: number;
  voteRate?: number;
  includeInStories?: boolean;
  isSensitive?: boolean;
  quiz?: {
    question: string;
    options: [string, string, string];
    correctIndex: number;
    explanation: string;
  };
}

/**
 * Seluruh artikel dummy telah dihapus.
 * Feed Kurioz 100% bersumber dari pipeline RSS aktif (/api/public/feed).
 */
export const CURATED_ARTICLES: CuratedArticle[] = [];
