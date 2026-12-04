import {
  isFactsOnlyCategory,
  normalizeOfficialMediaName,
  resolveEditorialCategory,
  stripHtmlAndRawUrls,
  type EditorialCategory,
} from './categoryIllustrations.ts';

export type CarouselSlideRole = 'cover' | 'content' | 'closing';

export type SlideBankTypeCode =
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

export interface SlideBankDefinition {
  code: SlideBankTypeCode;
  label: string;
  icon: string;
  promptGuidance: string;
}

export const SLIDE_BANK: Record<SlideBankTypeCode, SlideBankDefinition> = {
  A: {
    code: 'A',
    label: 'Kenapa terjadi',
    icon: '💡',
    promptGuidance: 'Jelaskan pemicu atau latar belakang utama peristiwa ini berdasarkan fakta dari sumber.',
  },
  B: {
    code: 'B',
    label: 'Dampaknya ke kamu',
    icon: '💰',
    promptGuidance: 'Jelaskan dampak nyata peristiwa/kebijakan ini ke keseharian pembaca secara faktual (tanpa saran/anjuran).',
  },
  C: {
    code: 'C',
    label: 'Yang bisa kamu lakukan',
    icon: '✅',
    promptGuidance: 'Berikan langkah praktis yang relevan bagi pembaca (DILARANG untuk kategori Kesehatan dan Ekonomi).',
  },
  D: {
    code: 'D',
    label: 'Fakta seru',
    icon: '✨',
    promptGuidance: 'Angkat satu detail menarik yang terkonfirmasi dari sumber.',
  },
  E: {
    code: 'E',
    label: 'Konteks',
    icon: '💬',
    promptGuidance: 'Jelaskan secara faktual alasan topik ini ramai dibahas sesuai sumber.',
  },
  F: {
    code: 'F',
    label: 'Momen kunci',
    icon: '⚡',
    promptGuidance: 'Soroti titik balik atau peristiwa paling menentukan dari sumber.',
  },
  G: {
    code: 'G',
    label: 'Angka penting',
    icon: '📊',
    promptGuidance: 'Tampilkan data atau angka kunci yang benar-benar ada di sumber beserta konteks singkatnya.',
  },
  H: {
    code: 'H',
    label: 'Apa selanjutnya',
    icon: '🧭',
    promptGuidance: 'Jelaskan jadwal, tahapan, atau perkembangan berikutnya yang disebut dalam sumber.',
  },
  I: {
    code: 'I',
    label: 'Dua sisi',
    icon: '⚖️',
    promptGuidance: 'Sajikan dua sudut pandang berbeda secara seimbang dan netral berdasarkan sumber.',
  },
  J: {
    code: 'J',
    label: 'Istilah penting',
    icon: '📖',
    promptGuidance: 'Jelaskan satu istilah penting dari artikel dengan bahasa sederhana.',
  },
  K: {
    code: 'K',
    label: 'Cara kerjanya',
    icon: '⚙️',
    promptGuidance: 'Uraikan mekanisme atau cara kerja topik ini secara singkat.',
  },
  L: {
    code: 'L',
    label: 'Perbandingan',
    icon: '🔄',
    promptGuidance: 'Bandingkan kondisi sebelum vs sesudah sesuai fakta sumber.',
  },
  SENSITIVE_FACT: {
    code: 'SENSITIVE_FACT',
    label: 'Fakta penting',
    icon: '',
    promptGuidance: 'Sajikan hanya fakta inti yang terkonfirmasi dari sumber dengan nada tenang, netral, dan tanpa emoji.',
  },
};

/** 4 tipe resmi yang boleh dipilih untuk Slide 3 (atau pengganti Slide 2 jika dampak tidak ada) */
export const SLIDE3_ALLOWED_CODES: SlideBankTypeCode[] = ['G', 'I', 'A', 'H'];

export const SLIDE3_OPTIONS: SlideBankDefinition[] = [
  SLIDE_BANK.G,
  SLIDE_BANK.I,
  SLIDE_BANK.A,
  SLIDE_BANK.H,
];

/** Opsi dropdown Slide 2 + Slide 3 di dashboard admin */
export const SLIDE_BANK_OPTIONS: SlideBankDefinition[] = [
  SLIDE_BANK.B,
  SLIDE_BANK.G,
  SLIDE_BANK.I,
  SLIDE_BANK.A,
  SLIDE_BANK.H,
];

export const VALID_BANK_CODES = new Set<SlideBankTypeCode>([
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'SENSITIVE_FACT',
]);

export interface CarouselSlideItem {
  role?: CarouselSlideRole;
  slideType?: SlideBankTypeCode;
  badge: string;
  heading: string;
  caption: string;
  bullets?: string[];
  imageUrl?: string;
  sourceName?: string;
  creditLabel?: string;
  needsAdminInput?: boolean;
}

export interface CarouselBuildableArticle {
  title: string;
  imageUrl: string;
  category?: string;
  editorialCategory?: EditorialCategory | string;
  tags?: string[];
  sourceName?: string;
  shortName?: string;
  sourceUrl?: string;
  whyImportant?: string;
  intinya?: string[];
  paragraphs?: string[];
  isSensitive?: boolean;
  carouselSlides?: CarouselSlideItem[];
}

const POLITICS_KEYWORDS = [
  'politik',
  'kebijakan',
  'dpr',
  'pemilu',
  'pilkada',
  'menteri',
  'presiden',
  'kementerian',
  'undang-undang',
  'ruu',
  'perppu',
  'partai',
  'koalisi',
  'parlemen',
  'kabinet',
  'mahkamah konstitusi',
  'kpk',
];

const ENTERTAINMENT_KEYWORDS = [
  'hiburan',
  'film',
  'musik',
  'konser',
  'bioskop',
  'serial',
  'drama',
  'pop culture',
  'aktor',
  'aktris',
  'penyanyi',
  'album',
];

export function isPoliticsArticle(input: {
  category?: string;
  editorialCategory?: string;
  tags?: string[];
  title?: string;
}): boolean {
  const ed = (input.editorialCategory || '').toLowerCase();
  if (ed.includes('politik')) return true;
  const corpus = [
    input.category || '',
    ed,
    ...(Array.isArray(input.tags) ? input.tags : []),
    input.title || '',
  ]
    .join(' ')
    .toLowerCase();
  return POLITICS_KEYWORDS.some((kw) => corpus.includes(kw));
}

export function isEntertainmentArticle(input: {
  category?: string;
  editorialCategory?: string;
  tags?: string[];
  title?: string;
}): boolean {
  const ed = (input.editorialCategory || '').toLowerCase();
  if (ed.includes('hiburan')) return true;
  const corpus = [
    input.category || '',
    ed,
    ...(Array.isArray(input.tags) ? input.tags : []),
    input.title || '',
  ]
    .join(' ')
    .toLowerCase();
  return ENTERTAINMENT_KEYWORDS.some((kw) => corpus.includes(kw));
}

export function getDefaultSlideTypesForArticle(input: {
  category?: string;
  editorialCategory?: string;
  tags?: string[];
  title?: string;
  isSensitive?: boolean;
}): SlideBankTypeCode[] {
  if (input.isSensitive) {
    return ['SENSITIVE_FACT', 'A'];
  }
  const ed = resolveEditorialCategory(input.editorialCategory, input.category);
  if (ed === 'Politik & Kebijakan' || ed === 'Hukum & Kriminal') return ['B', 'I'];
  if (ed === 'Ekonomi & Keuangan' || ed === 'Olahraga' || ed === 'Sains & Lingkungan') return ['B', 'G'];
  if (ed === 'Hiburan' || ed === 'Teknologi') return ['B', 'H'];
  return ['B', 'A'];
}

export function stripHtmlTags(raw: string): string {
  return stripHtmlAndRawUrls(raw);
}

export function stripSlideNumberPrefix(rawBadge: string): string {
  return rawBadge
    .replace(/^Slide\s*\d+\s*\/\s*\d+\s*[·•\-:]?\s*/i, '')
    .replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]+\s*/u, '')
    .trim();
}

export function stripEmojiChars(text: string): string {
  return text
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function clampWords(text: string, maxWords: number): string {
  const clean = stripHtmlTags(text).replace(/[…]+$/g, '').trim();
  if (!clean) return '';
  const words = clean.split(/\s+/);
  if (words.length <= maxWords) return clean;
  return words
    .slice(0, maxWords)
    .join(' ')
    .replace(/[,;:\-–—…]+$/g, '')
    .trim();
}

export function resolveSlideTypeFromLabel(
  rawType?: string,
  rawBadge?: string,
  fallback: SlideBankTypeCode = 'G'
): SlideBankTypeCode {
  if (rawType && VALID_BANK_CODES.has(rawType as SlideBankTypeCode)) {
    return rawType as SlideBankTypeCode;
  }
  const cleanBadge = stripSlideNumberPrefix(rawBadge || '').toLowerCase();
  if (cleanBadge.includes('dampak')) return 'B';
  if (cleanBadge.includes('angka') || cleanBadge.includes('data')) return 'G';
  if (cleanBadge.includes('dua sisi') || cleanBadge.includes('sisi')) return 'I';
  if (cleanBadge.includes('kenapa') || cleanBadge.includes('sebab')) return 'A';
  if (cleanBadge.includes('selanjut') || cleanBadge.includes('berikut')) return 'H';
  if (cleanBadge.includes('fakta penting')) return 'SENSITIVE_FACT';
  return fallback;
}

function normalizeForOverlap(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(tokens);
}

/**
 * Returns true if `candidate` substantially repeats any bullet in `intinya`.
 */
export function isRepeatingIntinya(candidate: string, intinya: string[]): boolean {
  const candNorm = stripHtmlTags(candidate).toLowerCase().replace(/[…]+/g, '').trim();
  if (!candNorm) return false;
  const candTokens = normalizeForOverlap(candNorm);
  if (candTokens.size === 0) return false;

  for (const bullet of intinya) {
    const bulletNorm = stripHtmlTags(bullet).toLowerCase().replace(/[…]+/g, '').trim();
    if (!bulletNorm) continue;
    if (candNorm === bulletNorm || bulletNorm.includes(candNorm) || candNorm.includes(bulletNorm)) {
      return true;
    }
    const bulletTokens = normalizeForOverlap(bulletNorm);
    if (bulletTokens.size === 0) continue;
    let shared = 0;
    for (const t of candTokens) {
      if (bulletTokens.has(t)) shared += 1;
    }
    const overlapRatio = shared / Math.min(candTokens.size, bulletTokens.size);
    if (overlapRatio >= 0.68) {
      return true;
    }
  }
  return false;
}

function sanitizeBullets(bullets?: string[], sensitive = false): string[] | undefined {
  if (!Array.isArray(bullets)) return undefined;
  const cleaned = bullets
    .map((b) => {
      const text = stripHtmlTags(String(b || '')).replace(/^[•\-–—*]\s*/, '').trim();
      const noEmoji = sensitive ? stripEmojiChars(text) : text;
      return clampWords(noEmoji, 8);
    })
    .filter(Boolean)
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Guarantees every Kurioz article follows the 3-slide carousel structure (Bagian 3 & 4):
 * - Slide 1 (cover): Content-driven cover (Angka / Ilustrasi Khusus / Pertanyaan Poll) + "Sumber: [nama media resmi]"
 * - Slide 2 (content): "Dampaknya ke kamu" (max 18 words), or replacement factual type if unavailable
 * - Slide 3 (content): Angka penting / Dua sisi / Kenapa terjadi / Apa selanjutnya (max 18 words OR max 3 short bullets)
 * - NO generic category graphics, NO Instagram "Disarikan dari", NO HTML/URLs.
 */
export function buildArticleCarouselSlides(
  article: CarouselBuildableArticle,
  options?: { includeEmptySlots?: boolean }
): CarouselSlideItem[] {
  const includeEmptySlots = Boolean(options?.includeEmptySlots);
  const sensitive = Boolean(article.isSensitive);
  const resolvedEditorial = resolveEditorialCategory(article.editorialCategory, article.category);
  const factsOnly = isFactsOnlyCategory(resolvedEditorial, article.category);

  const rawSlides = Array.isArray(article.carouselSlides) ? article.carouselSlides : [];
  const existingCover = rawSlides.find((s) => s && (s.role === 'cover' || s === rawSlides[0]));

  const officialSource = normalizeOfficialMediaName(
    article.shortName || article.sourceName || existingCover?.sourceName || '',
    article.sourceUrl
  );
  const creditLabel = `Sumber: ${officialSource}`;

  const coverHook = clampWords(
    String(existingCover?.heading || article.title || '').trim(),
    8
  );

  // Only preserve custom generated/uploaded illustration URLs (NEVER legacy category-illustrations)
  const rawCoverImg =
    typeof article.imageUrl === 'string' &&
    article.imageUrl.trim() &&
    !article.imageUrl.startsWith('/assets/category-illustrations/')
      ? article.imageUrl.trim()
      : typeof existingCover?.imageUrl === 'string' &&
          existingCover.imageUrl.trim() &&
          !existingCover.imageUrl.startsWith('/assets/category-illustrations/')
        ? existingCover.imageUrl.trim()
        : '';

  const coverSlide: CarouselSlideItem = {
    role: 'cover',
    badge: resolvedEditorial,
    heading: coverHook || clampWords(article.title || 'Kabar Hari Ini', 8),
    caption: '',
    sourceName: officialSource,
    creditLabel,
    imageUrl: rawCoverImg,
  };

  const existingContent = rawSlides.filter((s) => s && s.role === 'content').slice(0, 2);
  const defaults = getDefaultSlideTypesForArticle({
    category: article.category,
    editorialCategory: resolvedEditorial,
    tags: article.tags,
    title: article.title,
    isSensitive: sensitive,
  });

  const buildContentSlot = (slotIdx: 0 | 1): CarouselSlideItem | null => {
    const raw = existingContent[slotIdx];
    const defaultType: SlideBankTypeCode =
      slotIdx === 0 ? (defaults[0] || 'B') : (defaults[1] || 'G');

    let resolvedType: SlideBankTypeCode = raw?.slideType
      ? resolveSlideTypeFromLabel(raw.slideType, raw.badge, defaultType)
      : defaultType;

    // Kesehatan & Ekonomi: dilarang slide saran/anjuran (C) -> ubah ke tipe faktual
    if (factsOnly && resolvedType === 'C') {
      resolvedType = slotIdx === 0 ? 'B' : 'G';
    }
    // Slide 3 harus salah satu dari Angka penting / Dua sisi / Kenapa terjadi / Apa selanjutnya
    if (slotIdx === 1 && !SLIDE3_ALLOWED_CODES.includes(resolvedType) && !sensitive) {
      resolvedType = 'G';
    }
    if (sensitive && slotIdx === 0) {
      resolvedType = 'SENSITIVE_FACT';
    }

    const bankDef = SLIDE_BANK[resolvedType] || SLIDE_BANK.A;
    const rawBullets = slotIdx === 1 ? sanitizeBullets(raw?.bullets, sensitive) : undefined;
    const rawCaption = stripHtmlTags(String(raw?.caption || ''));
    const cleanCaption = rawBullets
      ? ''
      : clampWords(sensitive ? stripEmojiChars(rawCaption) : rawCaption, 18);
    const rawHeading = stripHtmlTags(String(raw?.heading || ''));
    const cleanHeading = clampWords(sensitive ? stripEmojiChars(rawHeading) : rawHeading, 8);

    const hasBody = Boolean(cleanCaption || (rawBullets && rawBullets.length > 0));
    const needsAdminInput = Boolean(raw?.needsAdminInput || !hasBody);

    if (needsAdminInput && !includeEmptySlots) {
      return null;
    }

    return {
      role: 'content',
      slideType: resolvedType,
      badge: bankDef.label,
      heading: cleanHeading || (needsAdminInput ? 'Perlu diisi admin' : bankDef.label),
      caption: cleanCaption,
      ...(rawBullets ? { bullets: rawBullets } : {}),
      ...(needsAdminInput ? { needsAdminInput: true } : {}),
    };
  };

  const contentSlides = [buildContentSlot(0), buildContentSlot(1)].filter(
    (s): s is CarouselSlideItem => Boolean(s)
  );

  return [coverSlide, ...contentSlides];
}

export function getSlideBankIcon(slideType?: SlideBankTypeCode, sensitive = false): string {
  if (sensitive) return '';
  if (!slideType || slideType === 'SENSITIVE_FACT') return '';
  return SLIDE_BANK[slideType]?.icon || '';
}
