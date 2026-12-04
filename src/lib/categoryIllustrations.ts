import type { CoreCategory } from '../data/curatedArticles.ts';

/**
 * Bagian 5: Daftar tetap 13 kategori akurat Kurioz.
 */
export type EditorialCategory =
  | 'Ekonomi & Keuangan'
  | 'Kerja & Karier'
  | 'Teknologi'
  | 'Olahraga'
  | 'Hiburan'
  | 'Kesehatan'
  | 'Pendidikan'
  | 'Gaya Hidup'
  | 'Sains & Lingkungan'
  | 'Politik & Kebijakan'
  | 'Hukum & Kriminal'
  | 'Nasional'
  | 'Internasional';

export const EDITORIAL_CATEGORIES: EditorialCategory[] = [
  'Ekonomi & Keuangan',
  'Kerja & Karier',
  'Teknologi',
  'Olahraga',
  'Hiburan',
  'Kesehatan',
  'Pendidikan',
  'Gaya Hidup',
  'Sains & Lingkungan',
  'Politik & Kebijakan',
  'Hukum & Kriminal',
  'Nasional',
  'Internasional',
];

export interface CategoryThemeEntry {
  category: EditorialCategory;
  slug: string;
  coreCategory: CoreCategory;
  /** True for Kesehatan & Ekonomi — general info only, no personal advice */
  factsOnlySlides: boolean;
  /** True for Politik & Kebijakan and Hukum & Kriminal — always held for admin review */
  requiresAdminReview: boolean;
  /** Soft pastel surface for Slide 2 & Slide 3 content cards */
  slideBg: string;
  chipBg: string;
  chipText: string;
  dotColor: string;
}

export const CATEGORY_THEME_LIBRARY: Record<EditorialCategory, CategoryThemeEntry> = {
  'Ekonomi & Keuangan': {
    category: 'Ekonomi & Keuangan',
    slug: 'ekonomi-keuangan',
    coreCategory: 'Keuangan',
    factsOnlySlides: true,
    requiresAdminReview: false,
    slideBg: 'bg-[#FFF5D9]',
    chipBg: 'bg-[#FBE4A4]',
    chipText: 'text-[#5A3900]',
    dotColor: 'bg-[#946000]',
  },
  'Kerja & Karier': {
    category: 'Kerja & Karier',
    slug: 'kerja-karier',
    coreCategory: 'Keuangan',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#F1ECFF]',
    chipBg: 'bg-[#E1D6FF]',
    chipText: 'text-[#311F6B]',
    dotColor: 'bg-[#5B3FC4]',
  },
  Teknologi: {
    category: 'Teknologi',
    slug: 'teknologi',
    coreCategory: 'Teknologi',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#E6ECFF]',
    chipBg: 'bg-[#D0DCFF]',
    chipText: 'text-[#1D2D6E]',
    dotColor: 'bg-[#2E46A8]',
  },
  Olahraga: {
    category: 'Olahraga',
    slug: 'olahraga',
    coreCategory: 'Gaya Hidup',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#E3F7ED]',
    chipBg: 'bg-[#C4EBD8]',
    chipText: 'text-[#0E4A2F]',
    dotColor: 'bg-[#17784C]',
  },
  Hiburan: {
    category: 'Hiburan',
    slug: 'hiburan',
    coreCategory: 'Gaya Hidup',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#FCE8F6]',
    chipBg: 'bg-[#F7CBEA]',
    chipText: 'text-[#661951]',
    dotColor: 'bg-[#9C2B7C]',
  },
  Kesehatan: {
    category: 'Kesehatan',
    slug: 'kesehatan',
    coreCategory: 'Kesehatan',
    factsOnlySlides: true,
    requiresAdminReview: false,
    slideBg: 'bg-[#E1F7F2]',
    chipBg: 'bg-[#C0ECE2]',
    chipText: 'text-[#0D4A3B]',
    dotColor: 'bg-[#13725B]',
  },
  Pendidikan: {
    category: 'Pendidikan',
    slug: 'pendidikan',
    coreCategory: 'Sains',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#E8F1FF]',
    chipBg: 'bg-[#CEE1FF]',
    chipText: 'text-[#16366B]',
    dotColor: 'bg-[#2658AD]',
  },
  'Gaya Hidup': {
    category: 'Gaya Hidup',
    slug: 'gaya-hidup',
    coreCategory: 'Gaya Hidup',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#FFF0E6]',
    chipBg: 'bg-[#FADBC5]',
    chipText: 'text-[#612C0C]',
    dotColor: 'bg-[#9E4A16]',
  },
  'Sains & Lingkungan': {
    category: 'Sains & Lingkungan',
    slug: 'sains-lingkungan',
    coreCategory: 'Sains',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#E7F4EC]',
    chipBg: 'bg-[#CBE8D6]',
    chipText: 'text-[#144B2B]',
    dotColor: 'bg-[#1E7542]',
  },
  'Politik & Kebijakan': {
    category: 'Politik & Kebijakan',
    slug: 'politik-kebijakan',
    coreCategory: 'Keuangan',
    factsOnlySlides: false,
    requiresAdminReview: true,
    slideBg: 'bg-[#ECEEF4]',
    chipBg: 'bg-[#DDE1EC]',
    chipText: 'text-[#282D3C]',
    dotColor: 'bg-[#4B5266]',
  },
  'Hukum & Kriminal': {
    category: 'Hukum & Kriminal',
    slug: 'hukum-kriminal',
    coreCategory: 'Keuangan',
    factsOnlySlides: false,
    requiresAdminReview: true,
    slideBg: 'bg-[#F0EEF4]',
    chipBg: 'bg-[#DFDCE8]',
    chipText: 'text-[#2D263D]',
    dotColor: 'bg-[#544A6E]',
  },
  Nasional: {
    category: 'Nasional',
    slug: 'nasional',
    coreCategory: 'Keuangan',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#FDECEF]',
    chipBg: 'bg-[#F9D2DA]',
    chipText: 'text-[#691727]',
    dotColor: 'bg-[#A1233C]',
  },
  Internasional: {
    category: 'Internasional',
    slug: 'internasional',
    coreCategory: 'Sains',
    factsOnlySlides: false,
    requiresAdminReview: false,
    slideBg: 'bg-[#E5F2FF]',
    chipBg: 'bg-[#CAE2FF]',
    chipText: 'text-[#123D6B]',
    dotColor: 'bg-[#1D5CA0]',
  },
};

export function isValidEditorialCategory(value: unknown): value is EditorialCategory {
  return typeof value === 'string' && EDITORIAL_CATEGORIES.includes(value as EditorialCategory);
}

export function mapEditorialCategoryToCoreCategory(category?: string): CoreCategory {
  if (isValidEditorialCategory(category)) {
    return CATEGORY_THEME_LIBRARY[category].coreCategory;
  }
  const lower = (category || '').trim().toLowerCase();
  if (
    lower.includes('ekonomi') ||
    lower.includes('keuangan') ||
    lower.includes('politik') ||
    lower.includes('hukum') ||
    lower.includes('kriminal') ||
    lower.includes('nasional') ||
    lower.includes('karier') ||
    lower.includes('karir') ||
    lower.includes('kerja')
  ) {
    return 'Keuangan';
  }
  if (lower.includes('tekno')) return 'Teknologi';
  if (lower.includes('kesehatan')) return 'Kesehatan';
  if (
    lower.includes('sains') ||
    lower.includes('lingkungan') ||
    lower.includes('pendidikan') ||
    lower.includes('internasional')
  ) {
    return 'Sains';
  }
  return 'Gaya Hidup';
}

export function resolveEditorialCategory(
  editorialCategory?: string,
  fallbackCoreCategory?: string
): EditorialCategory {
  if (isValidEditorialCategory(editorialCategory)) {
    return editorialCategory;
  }
  const lower = (editorialCategory || fallbackCoreCategory || '').trim().toLowerCase();
  if (lower.includes('ekonomi') || lower.includes('keuangan') || lower.includes('sembako')) {
    return 'Ekonomi & Keuangan';
  }
  if (lower.includes('kerja') || lower.includes('karier') || lower.includes('karir')) {
    return 'Kerja & Karier';
  }
  if (lower.includes('tekno')) return 'Teknologi';
  if (lower.includes('olahraga') || lower.includes('bola')) return 'Olahraga';
  if (lower.includes('hiburan') || lower.includes('film') || lower.includes('musik')) {
    return 'Hiburan';
  }
  if (lower.includes('kesehatan') || lower.includes('medis') || lower.includes('gizi')) {
    return 'Kesehatan';
  }
  if (lower.includes('pendidikan') || lower.includes('sekolah') || lower.includes('kampus')) {
    return 'Pendidikan';
  }
  if (lower.includes('sains') || lower.includes('lingkungan') || lower.includes('iklim') || lower.includes('cuaca')) {
    return 'Sains & Lingkungan';
  }
  if (lower.includes('politik') || lower.includes('kebijakan')) return 'Politik & Kebijakan';
  if (lower.includes('hukum') || lower.includes('kriminal')) return 'Hukum & Kriminal';
  if (lower.includes('internasional') || lower.includes('dunia')) return 'Internasional';
  if (lower.includes('nasional')) return 'Nasional';
  return 'Gaya Hidup';
}

export const EDITORIAL_TO_CORE_CATEGORY: Record<EditorialCategory, CoreCategory> = {
  'Ekonomi & Keuangan': 'Keuangan',
  'Kerja & Karier': 'Keuangan',
  Teknologi: 'Teknologi',
  Olahraga: 'Gaya Hidup',
  Hiburan: 'Gaya Hidup',
  Kesehatan: 'Kesehatan',
  Pendidikan: 'Sains',
  'Gaya Hidup': 'Gaya Hidup',
  'Sains & Lingkungan': 'Sains',
  'Politik & Kebijakan': 'Keuangan',
  'Hukum & Kriminal': 'Keuangan',
  Nasional: 'Keuangan',
  Internasional: 'Sains',
};

export function getCategoryPalette(
  editorialCategory?: string,
  fallbackCoreCategory?: string
): CategoryThemeEntry {
  const resolved = resolveEditorialCategory(editorialCategory, fallbackCoreCategory);
  return CATEGORY_THEME_LIBRARY[resolved];
}

/** Backwards-compatible accessor for slide pastel surfaces (zero generic illustrations). */
export function getFixedCategoryIllustration(
  editorialCategory?: string,
  fallbackCoreCategory?: string
): CategoryThemeEntry & { illustrationUrl: string; illustrationAlt: string } {
  const resolved = resolveEditorialCategory(editorialCategory, fallbackCoreCategory);
  const entry = CATEGORY_THEME_LIBRARY[resolved];
  return {
    ...entry,
    illustrationUrl: '',
    illustrationAlt: `Ilustrasi konten ${resolved} Kurioz`,
  };
}

export function isFactsOnlyCategory(
  editorialCategory?: string,
  fallbackCoreCategory?: string
): boolean {
  const resolved = resolveEditorialCategory(editorialCategory, fallbackCoreCategory);
  return CATEGORY_THEME_LIBRARY[resolved].factsOnlySlides;
}

export function isOfficialMediaCheckRequired(input: {
  editorialCategory?: string;
  category?: string;
  isSensitive?: boolean;
}): boolean {
  if (input.isSensitive) return true;
  const resolved = resolveEditorialCategory(input.editorialCategory, input.category);
  return CATEGORY_THEME_LIBRARY[resolved].requiresAdminReview;
}

export function normalizeInstagramHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#\s]/)[0]
    ?.replace(/[^a-zA-Z0-9._]/g, '')
    .toLowerCase();
  return cleaned ? `@${cleaned}` : '';
}

export function sanitizeExternalHttpUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const DOMAIN_OFFICIAL_NAME_MAP: Array<[string, string]> = [
  ['kompas.com', 'Kompas.com'],
  ['kompas.id', 'Kompas.id'],
  ['cnnindonesia.com', 'CNN Indonesia'],
  ['cnbcindonesia.com', 'CNBC Indonesia'],
  ['bbc.com', 'BBC Indonesia'],
  ['bbc.co.uk', 'BBC Indonesia'],
  ['antaranews.com', 'ANTARA'],
  ['detik.com', 'Detik.com'],
  ['tempo.co', 'Tempo.co'],
  ['tirto.id', 'Tirto.id'],
  ['katadata.co.id', 'Katadata'],
  ['kontan.co.id', 'Kontan'],
  ['kumparan.com', 'Kumparan'],
  ['liputan6.com', 'Liputan6'],
  ['bisnis.com', 'Bisnis.com'],
  ['republika.co.id', 'Republika'],
  ['idntimes.com', 'IDN Times'],
  ['suara.com', 'Suara.com'],
  ['merdeka.com', 'Merdeka.com'],
  ['viva.co.id', 'VIVA'],
  ['okezone.com', 'Okezone'],
  ['tribunnews.com', 'Tribunnews'],
  ['sindonews.com', 'SINDOnews'],
  ['mediaindonesia.com', 'Media Indonesia'],
  ['jawapos.com', 'Jawa Pos'],
  ['metrotvnews.com', 'MetroTV News'],
  ['tvonenews.com', 'tvOneNews'],
  ['mongabay.co.id', 'Mongabay Indonesia'],
  ['alodokter.com', 'Alodokter'],
  ['halodoc.com', 'Halodoc'],
  ['bmkg.go.id', 'BMKG'],
  ['ojk.go.id', 'OJK'],
  ['bi.go.id', 'Bank Indonesia'],
  ['kemenkeu.go.id', 'Kemenkeu'],
  ['kemkes.go.id', 'Kemenkes'],
  ['bps.go.id', 'BPS'],
  ['kemenaker.go.id', 'Kemnaker'],
  ['narasi.tv', 'Narasi'],
  ['thejakartapost.com', 'The Jakarta Post'],
  ['reuters.com', 'Reuters'],
  ['apnews.com', 'AP News'],
];

const RAW_NAME_NORMALIZATION: Record<string, string> = {
  cnnindonesia: 'CNN Indonesia',
  'cnn indonesia': 'CNN Indonesia',
  'cnn id': 'CNN Indonesia',
  cnbcindonesia: 'CNBC Indonesia',
  'cnbc indonesia': 'CNBC Indonesia',
  'cnbc id': 'CNBC Indonesia',
  bbc: 'BBC Indonesia',
  'bbc news': 'BBC Indonesia',
  'bbc news indonesia': 'BBC Indonesia',
  'bbc indonesia': 'BBC Indonesia',
  'bbc id': 'BBC Indonesia',
  kompas: 'Kompas.com',
  'kompas.com': 'Kompas.com',
  'kompas tekno': 'Kompas.com',
  'kompas money': 'Kompas.com',
  'kompas bola': 'Kompas.com',
  antara: 'ANTARA',
  'antara news': 'ANTARA',
  antaranews: 'ANTARA',
  'antaranews.com': 'ANTARA',
  detik: 'Detik.com',
  detikcom: 'Detik.com',
  'detik.com': 'Detik.com',
  detiknews: 'Detik.com',
  detikfinance: 'Detik.com',
  detikinet: 'Detik.com',
  detikhealth: 'Detik.com',
  detiksport: 'Detik.com',
  detikhot: 'Detik.com',
  tempo: 'Tempo.co',
  'tempo.co': 'Tempo.co',
  tirto: 'Tirto.id',
  'tirto.id': 'Tirto.id',
  katadata: 'Katadata',
  'katadata.co.id': 'Katadata',
  kontan: 'Kontan',
  'kontan.co.id': 'Kontan',
  kumparan: 'Kumparan',
  liputan6: 'Liputan6',
  bisnis: 'Bisnis.com',
  'bisnis.com': 'Bisnis.com',
  republika: 'Republika',
  idntimes: 'IDN Times',
  'idn times': 'IDN Times',
  suara: 'Suara.com',
  'suara.com': 'Suara.com',
  merdeka: 'Merdeka.com',
  'merdeka.com': 'Merdeka.com',
  tribunnews: 'Tribunnews',
  sindonews: 'SINDOnews',
  jawapos: 'Jawa Pos',
  'jawa pos': 'Jawa Pos',
  metrotvnews: 'MetroTV News',
  tvonenews: 'tvOneNews',
  okezone: 'Okezone',
  viva: 'VIVA',
  mongabay: 'Mongabay Indonesia',
  alodokter: 'Alodokter',
  halodoc: 'Halodoc',
  bmkg: 'BMKG',
};

const GENERIC_BAD_MEDIA_NAMES = new Set([
  'news',
  'google',
  'google news',
  'vertexaisearch',
  'vertexaisearch.cloud.google.com',
  'news.google.com',
  'sumber',
  'sumber riset',
  'media',
  'media resmi',
  'redaksi',
]);

export function deriveMediaNameFromUrl(url?: string | null): string {
  const safe = sanitizeExternalHttpUrl(url);
  if (!safe) return '';
  try {
    const host = new URL(safe).hostname.replace(/^www\./i, '').toLowerCase();
    for (const [domainSuffix, officialName] of DOMAIN_OFFICIAL_NAME_MAP) {
      if (host === domainSuffix || host.endsWith(`.${domainSuffix}`)) {
        return officialName;
      }
    }
    if (host.includes('google.com') || host.includes('vertexaisearch')) {
      return '';
    }
    const parts = host.split('.').filter(Boolean);
    const root = parts.length >= 2 && (parts[parts.length - 1] === 'id' || parts[parts.length - 1] === 'uk') && parts.length >= 3
      ? parts[parts.length - 3]
      : parts[0] || host;
    const mapped = RAW_NAME_NORMALIZATION[root.toLowerCase()];
    if (mapped) return mapped;
    if (GENERIC_BAD_MEDIA_NAMES.has(root.toLowerCase())) return '';
    return root.charAt(0).toUpperCase() + root.slice(1);
  } catch {
    return '';
  }
}

export function normalizeOfficialMediaName(rawName?: string | null, url?: string | null): string {
  // Prefer domain lookup when URL is a known official outlet
  const fromUrl = deriveMediaNameFromUrl(url);
  if (fromUrl) return fromUrl;

  const cleaned = String(rawName || '')
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned) {
    const lower = cleaned.toLowerCase();
    const mapped = RAW_NAME_NORMALIZATION[lower];
    if (mapped) return mapped;
    for (const [domainSuffix, officialName] of DOMAIN_OFFICIAL_NAME_MAP) {
      if (lower.includes(domainSuffix)) return officialName;
    }
    if (!GENERIC_BAD_MEDIA_NAMES.has(lower)) {
      return cleaned;
    }
  }
  return 'Media Nasional';
}

/**
 * Bagian 3 Langkah 4 & 5: Sanitasi teks polos — hapus tag HTML, markdown link, & URL mentah.
 */
export function stripHtmlAndRawUrls(input?: string | null): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, '$1')
    .replace(/https?:\/\/[^\s<>()]+/gi, '')
    .replace(/\bwww\.[a-z0-9.-]+\.[a-z]{2,}[^\s<>()]*/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

export const CATEGORY_CLASSIFICATION_RULES = [
  'Daftar 13 kategori wajib (pilih tepat 1 paling akurat):',
  '- Ekonomi & Keuangan: harga barang, inflasi, pajak, investasi, perbankan, subsidi, UMKM, daya beli.',
  '- Kerja & Karier: gaji, UMR/UMP, WFH/WFO, PHK, rekrutmen, jam kerja, THR, kantor, freelancer.',
  '- Teknologi: AI, aplikasi, gadget, media sosial, keamanan siber, internet, startup, transportasi digital.',
  '- Olahraga: sepak bola, bulu tangkis, MotoGP, basket, lari, atlet, kompetisi olahraga.',
  '- Hiburan: film, musik, konser, drama, selebritas, game, budaya pop.',
  '- Kesehatan: gizi, tidur, olahraga fisik, penyakit, layanan BPJS/RS, kesehatan mental.',
  '- Pendidikan: sekolah, kuliah, SNBP/UTBK, beasiswa, kurikulum, guru, parenting pendidikan.',
  '- Gaya Hidup: kuliner, kopi, wisata, tren harian, hunian/kos, belanja, kebiasaan sehari-hari.',
  '- Sains & Lingkungan: iklim, cuaca ekstrem, polusi, energi terbarukan, antariksa, riset alam.',
  '- Politik & Kebijakan: UU, pemilu, kebijakan pemerintah/DPR, aturan publik baru.',
  '- Hukum & Kriminal: kasus hukum, penipuan, peradilan, keamanan publik, penegakan aturan.',
  '- Nasional: peristiwa domestik Indonesia lintas sektor, infrastruktur, transportasi umum.',
  '- Internasional: peristiwa luar negeri yang berdampak global atau relevan ke warga Indonesia.',
].join('\n');

