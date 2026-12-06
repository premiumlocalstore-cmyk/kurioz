/**
 * Core shared domain model, strict anti-template validator, research-driven
 * slide builder, and bulk-import parser for Kurioz Debate Polling Cards.
 *
 * ZERO template/placeholder strings anywhere in this file.
 * Zero browser-only imports so both Vite frontend and Node 22 ESM
 * server (`server.ts`) can import this module directly with `.ts` extension.
 */
import { inferOptionIconName, type OptionIconName } from './optionIconNames.ts';

export type DebateCardKind = 'RINGAN' | 'INSIGHT';

export type DebatePairRole = 'attitude' | 'behavior';

export type FeedSourceType = 'minat' | 'ramai' | 'eksplorasi' | 'wajib';

export type DebateCardStatus = 'draft' | 'scheduled' | 'published' | 'archived' | 'failed';

export type CoverPhotoStatus = 'ready' | 'failed' | 'missing';

export type IndustryCategory =
  | 'FMCG'
  | 'Fintech'
  | 'Asuransi'
  | 'Otomotif'
  | 'Travel'
  | 'F&B'
  | 'Ritel'
  | 'Teknologi'
  | 'Lainnya';

export const INDUSTRY_CATEGORIES: IndustryCategory[] = [
  'FMCG',
  'Fintech',
  'Asuransi',
  'Otomotif',
  'Travel',
  'F&B',
  'Ritel',
  'Teknologi',
  'Lainnya',
];

export type DebateCategory = string;

export const DEFAULT_DEBATE_CATEGORIES: DebateCategory[] = [
  'Makanan',
  'Kerja',
  'Keuangan',
  'Belanja',
  'Mobilitas',
  'Hiburan',
  'Keluarga',
  'Teknologi',
  'Gaya Hidup',
];

export const MAX_OPTION_LABEL_CHARS = 40;

export const MIN_PUBLIC_VOTES_FOR_PERCENTAGE = 10;
export const MIN_SEGMENT_RESPONDENTS = 30;

export const INSIGHT_METHODOLOGY_NOTE =
  'Responden adalah pengguna Kurioz yang memilih ikut polling (bukan sampel acak). Gunakan sebagai sinyal arah/uji hipotesis, bukan pengganti riset pasar formal.';

export const INDONESIAN_PROVINCES = [
  'Aceh',
  'Sumatera Utara',
  'Sumatera Barat',
  'Riau',
  'Kepulauan Riau',
  'Jambi',
  'Sumatera Selatan',
  'Kepulauan Bangka Belitung',
  'Bengkulu',
  'Lampung',
  'DKI Jakarta',
  'Banten',
  'Jawa Barat',
  'Jawa Tengah',
  'DI Yogyakarta',
  'Jawa Timur',
  'Bali',
  'Nusa Tenggara Barat',
  'Nusa Tenggara Timur',
  'Kalimantan Barat',
  'Kalimantan Tengah',
  'Kalimantan Selatan',
  'Kalimantan Timur',
  'Kalimantan Utara',
  'Sulawesi Utara',
  'Gorontalo',
  'Sulawesi Tengah',
  'Sulawesi Barat',
  'Sulawesi Selatan',
  'Sulawesi Tenggara',
  'Maluku',
  'Maluku Utara',
  'Papua',
  'Papua Barat',
  'Papua Barat Daya',
  'Papua Tengah',
  'Papua Pegunungan',
  'Papua Selatan',
] as const;

export type IndonesianProvince = (typeof INDONESIAN_PROVINCES)[number];

export const JAVA_PROVINCES = new Set<string>([
  'DKI Jakarta',
  'Banten',
  'Jawa Barat',
  'Jawa Tengah',
  'DI Yogyakarta',
  'Jawa Timur',
]);

export function getIslandGroupFromProvince(province?: string | null): 'Jawa' | 'Luar Jawa' | null {
  if (!province) return null;
  const trimmed = province.trim();
  if (!trimmed) return null;
  return JAVA_PROVINCES.has(trimmed) ? 'Jawa' : 'Luar Jawa';
}

export const getIslandGroup = getIslandGroupFromProvince;

export const GENDER_OPTIONS = [
  'Laki-laki',
  'Perempuan',
  'Tidak ingin menjawab',
] as const;

export type GenderOption = (typeof GENDER_OPTIONS)[number];

export interface DebatePollOption {
  id: string; // 'A' | 'B' | 'C' | 'D'
  label: string; // max 40 chars
  optionIcon?: string; // Lucide line icon name from OPTION_ICON_NAMES
}

/**
 * Bagian B: Research artifact per card (1x Gemini + Google Search)
 */
export interface ResearchFactItem {
  teks: string;
  sumber: string;
  tahun?: string;
  url: string;
}

export interface StructuredSourceRef {
  nama: string;
  tahun: string;
  url: string;
}

export interface OptionArgumentItem {
  optionId: string;
  teamName: string; // Descriptive camp name e.g. "Tim Setia Merek", NEVER "Sudut pandang A" / "Opsi A"
  alasan: string[]; // 2-3 real, specific reasons for choosing this option
}

export interface DebateCardResearch {
  fakta: ResearchFactItem[];
  pemicuTerkini: string;
  argumenPerOpsi: OptionArgumentItem[];
  takeaway: string[]; // 1-3 practical/useful tips or facts for reader
  researchedAt?: string | null;
}

export type DebateSlideType =
  | 'cover'
  | 'why_debated'
  | 'side_a'
  | 'side_b'
  | 'side_c'
  | 'side_d'
  | 'takeaway'
  | 'often_forgotten';

export interface DebateCarouselSlide {
  id: string;
  type: DebateSlideType;
  label: string; // Sentence case: "Konteks", "Tim tebal", "Yang perlu kamu tahu"
  heading?: string;
  campName?: string;
  body?: string;
  points?: string[];
  source?: string | null;
  sources?: StructuredSourceRef[];
  linkedOptionIds?: string[];
}

export interface BehaviorFollowUpQuestion {
  question: string;
  options: Array<{ id: string; label: string }>;
  timing: 'immediate' | 'different_day';
}

/**
 * Full INTERNAL database record (Admin only — NEVER sent raw to public endpoints).
 */
export interface DebatePollCardRecord {
  id: string;
  slug: string;
  category: string;
  title: string; // max 8 words
  context: string; // raw editorial context / prompt seed
  narrative: string; // 2-3 sentences, max 45 words shown directly on card without swipe
  question: string; // max 15 words
  options: DebatePollOption[]; // 2-4 options, max 40 chars each
  allowMultiple?: boolean; // Single-choice (false) by default
  isScale: boolean;

  // Bagian B: Research results
  research: DebateCardResearch | null;
  generationError: string | null;

  // Visuals & Carousel (Bagian D & E)
  coverImageUrl: string | null;
  coverImagePrompt: string | null;
  coverImageAlt?: string | null;
  coverNeedsPhoto: boolean;
  coverPhotoStatus: CoverPhotoStatus;
  coverPhotoError: string | null;
  coverIsAiGenerated: boolean;
  stickerUrl?: string | null;
  stickerUrl2x?: string | null;
  stickerIsFallback?: boolean;
  stickerFallbackReason?: string | null;
  stickerGeneratedAt?: string | null;
  stickerError?: string | null;
  slides: DebateCarouselSlide[];

  // Sponsor & Publishing
  isSponsored: boolean;
  sponsorName: string | null;
  isSensitive?: boolean;
  status: DebateCardStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  isPollOfTheDay: boolean;

  // Counters
  impressions: number;
  sharesCount: number;
  savesCount: number;

  // INTERNAL ONLY — NEVER exposed in public API or HTML
  tujuanInsight: string;
  jenisKartu: DebateCardKind;
  kategoriIndustri: string;
  pertanyaanPerilakuTerkait: BehaviorFollowUpQuestion | null;
  pairedCardId?: string | null;
  pairRole?: DebatePairRole | null;

  // Search tags (auto-generated + editorial)
  tags?: string[];

  // Community Topic Suggestion credit ("Usulan dari [nama panggilan]")
  suggestedByNickname?: string | null;
  suggestionId?: string | null;

  // Editorial fact-check confirmation & test isolation flags
  factCheckApproved?: boolean;
  isTest?: boolean;

  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface PublicResearchSource {
  teks: string;
  sumber: string;
  nama: string;
  tahun: string;
  url: string;
}

/**
 * Strict PUBLIC payload — explicitly omits tujuanInsight, jenisKartu,
 * kategoriIndustri, pertanyaanPerilakuTerkait, and admin metadata.
 */
export interface PublicDebatePollCard {
  id: string;
  slug: string;
  category: string;
  title: string;
  context: string;
  narrative: string;
  question: string;
  options: DebatePollOption[];
  allowMultiple?: boolean;
  isScale: boolean;
  isSponsored: boolean;
  sponsorName: string | null;
  isSensitive: boolean;
  commentCount: number;
  coverImageUrl: string | null;
  coverImageAlt?: string | null;
  coverIsAiGenerated: boolean;
  coverNeedsPhoto: boolean;
  stickerUrl?: string | null;
  stickerUrl2x?: string | null;
  stickerIsFallback?: boolean;
  slides: DebateCarouselSlide[];
  takeawayOneLiner: string | null;
  sources: PublicResearchSource[];
  totalVotes: number;
  publishedAt: string;
  isPollOfTheDay: boolean;
  isClosed?: boolean;
  isTest?: boolean;
  tags?: string[];
  feedSource?: FeedSourceType;
  suggestedByNickname?: string | null;
}

const PLACEHOLDER_URL_HOSTS = new Set([
  'example.com',
  'www.example.com',
  'example.org',
  'example.net',
  'localhost',
  '127.0.0.1',
  'placeholder.com',
  'test.com',
]);

export function isTemporaryGroundingUrl(raw: string | null | undefined): boolean {
  const s = String(raw || '').trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'vertexaisearch.cloud.google.com' ||
      host.endsWith('.vertexaisearch.cloud.google.com')
    );
  } catch {
    return /vertexaisearch\.cloud\.google\.com/i.test(s);
  }
}

export function isPlaceholderUrl(raw: string | null | undefined): boolean {
  if (isTemporaryGroundingUrl(raw)) return true;
  const safe = sanitizeSafeHttpUrl(raw);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (PLACEHOLDER_URL_HOSTS.has(host) || host.endsWith('.example') || host.endsWith('.invalid')) {
      return true;
    }
    if (/\/(placeholder|todo|tbd|dummy|fake-url)/i.test(parsed.pathname)) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function isHomepageOnlyUrl(raw: string | null | undefined): boolean {
  const safe = sanitizeSafeHttpUrl(raw);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    const trimmedPath = parsed.pathname.replace(/\/+$/, '');
    const hasMeaningfulQuery = Array.from(parsed.searchParams.keys()).some(
      (k) => !/^utm_/i.test(k) && k !== 'ref'
    );
    return trimmedPath === '' && !hasMeaningfulQuery;
  } catch {
    return false;
  }
}

export interface CardFactualSourceAudit {
  hasFactualClaims: boolean;
  missingSource: boolean;
  homepageUrls: string[];
  placeholderUrls: string[];
  missingCoverPhoto: boolean;
  nonQuestionTitle: boolean;
  needsEditorialReview: boolean;
  reasons: string[];
}

export function auditCardFactualSources(card: {
  title?: string;
  narrative?: string;
  context?: string;
  coverImageUrl?: string | null;
  research?: DebateCardResearch | null;
  slides?: DebateCarouselSlide[];
}): CardFactualSourceAudit {
  const slides = card.slides || [];
  const narrativeText = (card.narrative ?? card.context ?? '').trim();
  const textToCheck = [
    narrativeText,
    ...slides.filter((s) => s.type !== 'cover').flatMap((s) => [s.body || '', ...(s.points || [])]),
  ].join(' ');
  const hasFactualClaims = hasUnsourcedStatClaim(textToCheck);

  const allUrls: string[] = [];
  for (const f of card.research?.fakta || []) {
    if (f.url?.trim()) allUrls.push(f.url.trim());
  }
  for (const s of slides) {
    for (const ref of s.sources || []) {
      if (ref.url?.trim()) allUrls.push(ref.url.trim());
    }
  }

  const uniqueUrls = Array.from(new Set(allUrls));
  const placeholderUrls = uniqueUrls.filter((u) => isPlaceholderUrl(u));
  const homepageUrls = uniqueUrls.filter((u) => !isPlaceholderUrl(u) && isHomepageOnlyUrl(u));
  const validNonPlaceholderUrls = uniqueUrls.filter(
    (u) => Boolean(sanitizeSafeHttpUrl(u)) && !isPlaceholderUrl(u)
  );
  const missingSource = hasFactualClaims && validNonPlaceholderUrls.length === 0;
  const missingCoverPhoto = !String(card.coverImageUrl || '').trim();
  const nonQuestionTitle = Boolean(card.title?.trim()) && !card.title!.trim().endsWith('?');

  const reasons: string[] = [];
  if (missingSource) reasons.push('Memuat angka atau klaim faktual tanpa tautan sumber.');
  if (placeholderUrls.length > 0) reasons.push('Ada tautan sumber placeholder.');
  if (homepageUrls.length > 0) reasons.push('Tautan sumber masih berupa beranda domain, bukan halaman spesifik.');
  if (missingCoverPhoto) reasons.push('Foto cover belum tersedia.');
  if (nonQuestionTitle) reasons.push('Judul belum berbentuk pertanyaan.');

  return {
    hasFactualClaims,
    missingSource,
    homepageUrls,
    placeholderUrls,
    missingCoverPhoto,
    nonQuestionTitle,
    needsEditorialReview: reasons.length > 0,
    reasons,
  };
}

export function sanitizeSafeHttpUrl(raw: string | null | undefined): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (isTemporaryGroundingUrl(s)) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function stripLeakedInternalTitleSuffix(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/\s*[·•\-—|]\s*(RINGAN|INSIGHT)\s*$/i, '')
    .replace(/\s*\((RINGAN|INSIGHT)(?:\s*[—\-–]\s*(?:Sikap|Perilaku))?\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PRESERVED_PROPER_WORDS: Record<string, string> = {
  ai: 'AI',
  hp: 'HP',
  gps: 'GPS',
  ktp: 'KTP',
  qr: 'QR',
  qris: 'QRIS',
  umkm: 'UMKM',
  wib: 'WIB',
  wita: 'WITA',
  wit: 'WIT',
  wfh: 'WFH',
  wfo: 'WFO',
  bpjs: 'BPJS',
  krl: 'KRL',
  mrt: 'MRT',
  lrt: 'LRT',
  cod: 'COD',
  ojk: 'OJK',
  bps: 'BPS',
  bi: 'BI',
  tv: 'TV',
  ac: 'AC',
  atm: 'ATM',
  ig: 'IG',
  wa: 'WA',
  sd: 'SD',
  smp: 'SMP',
  sma: 'SMA',
  s1: 'S1',
  s2: 'S2',
  indonesia: 'Indonesia',
  jakarta: 'Jakarta',
  bandung: 'Bandung',
  surabaya: 'Surabaya',
  jogja: 'Jogja',
  yogyakarta: 'Yogyakarta',
  jawa: 'Jawa',
  bali: 'Bali',
  sumatera: 'Sumatera',
  kalimantan: 'Kalimantan',
  sulawesi: 'Sulawesi',
  papua: 'Papua',
  kurioz: 'Kurioz',
  google: 'Google',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  ramadan: 'Ramadan',
  lebaran: 'Lebaran',
  natal: 'Natal',
  senin: 'Senin',
  selasa: 'Selasa',
  rabu: 'Rabu',
  kamis: 'Kamis',
  jumat: 'Jumat',
  sabtu: 'Sabtu',
  rp: 'Rp',
  pns: 'PNS',
  bumn: 'BUMN',
  cs: 'CS',
  ev: 'EV',
  kpr: 'KPR',
  thr: 'THR',
  umr: 'UMR',
};

export function stripEmDashes(raw: string): string {
  return String(raw || '')
    .replace(/([,;:.?!])\s*—\s*/g, '$1 ')
    .replace(/\s*—\s*/g, ', ')
    .replace(/—/g, '')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

function toSentenceCaseToken(
  token: string,
  capitalizeFirst: boolean,
  prevTokenLower = ''
): string {
  const match = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9-]+)([^A-Za-z0-9]*)$/);
  if (!match) return token;
  const [, prefix, core, suffix] = match;
  const lowerCore = core.toLowerCase();

  let nextCore: string;
  if (lowerCore === 'minggu' && prevTokenLower === 'hari') {
    // Only capitalize "Minggu" as the day of the week ("hari Minggu"), not "minggu ini"
    nextCore = 'Minggu';
  } else if (PRESERVED_PROPER_WORDS[lowerCore]) {
    nextCore = PRESERVED_PROPER_WORDS[lowerCore];
  } else if (core.includes('-')) {
    nextCore = core
      .split('-')
      .map((part) => PRESERVED_PROPER_WORDS[part.toLowerCase()] || part.toLowerCase())
      .join('-');
  } else if (/^rp\d/i.test(core)) {
    nextCore = `Rp${core.slice(2)}`;
  } else {
    nextCore = lowerCore;
  }

  if (capitalizeFirst && nextCore.length > 0 && !PRESERVED_PROPER_WORDS[lowerCore]) {
    nextCore = nextCore.charAt(0).toUpperCase() + nextCore.slice(1);
  }
  return `${prefix}${nextCore}${suffix}`;
}

/**
 * Convert team name to sentence case starting with "Tim " (e.g. "Tim on-cam seperlunya", "Tim tebal").
 */
export function toSentenceCaseTeamName(raw: string): string {
  const cleaned = stripEmDashes(stripEmojisFromText(raw || ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const withoutPrefix = cleaned.replace(/^tim\s+/i, '').trim();
  if (!withoutPrefix) return 'Tim';
  const tokens = withoutPrefix.split(' ');
  const body = tokens
    .map((tok, idx) =>
      toSentenceCaseToken(
        tok,
        false,
        idx > 0 ? tokens[idx - 1].replace(/[^A-Za-z]/g, '').toLowerCase() : ''
      )
    )
    .join(' ')
    .trim();
  return `Tim ${body}`;
}

/**
 * Bagian A1: Convert headline/question to Indonesian sentence case
 * (capitalize only first letter of sentence, preserve acronyms & proper nouns, zero em dashes).
 */
export function toSentenceCaseTitle(raw: string): string {
  const clean = stripEmDashes(stripLeakedInternalTitleSuffix(stripEmojisFromText(raw || '')))
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';

  const tokens = clean.split(' ');
  const converted = tokens.map((token, idx) =>
    toSentenceCaseToken(
      token,
      idx === 0,
      idx > 0 ? tokens[idx - 1].replace(/[^A-Za-z]/g, '').toLowerCase() : ''
    )
  );
  return converted.join(' ').trim();
}

export function extractSourceNameAndYear(
  rawSumber: string,
  explicitYear?: string | null
): { nama: string; tahun: string } {
  const clean = stripEmDashes(String(rawSumber || '').trim());
  const explicit = String(explicitYear || '').trim();
  const yearMatch = clean.match(/\b(20\d{2}|19\d{2})\b/);
  const tahun = explicit || (yearMatch ? yearMatch[1] : '');
  const nama = clean
    .replace(/[,\s(–-]*\b(20\d{2}|19\d{2})\b[)\s]*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[,\s-]+$/, '')
    .trim();
  return { nama: nama || clean, tahun };
}

export function toSentenceCaseSlideLabel(rawLabel: string, type: DebateSlideType): string {
  const trimmed = stripEmDashes(stripEmojisFromText(rawLabel || '')).trim();
  if (type === 'cover') return 'Cover';
  if (type === 'why_debated') {
    return 'Konteks';
  }
  if (type === 'takeaway' || type === 'often_forgotten') {
    if (!trimmed || /^yang\s+(perlu\s+kamu\s+tahu|sering\s+terlupa)$/i.test(trimmed)) {
      return 'Yang perlu kamu tahu';
    }
    return toSentenceCaseTitle(trimmed);
  }
  if (isTeamSlideType(type) || /^tim\s+/i.test(trimmed)) {
    return toSentenceCaseTeamName(trimmed);
  }
  return toSentenceCaseTitle(trimmed);
}

export function toPublicDebatePollCard(
  card: DebatePollCardRecord,
  totalVotes = 0,
  commentCount = 0
): PublicDebatePollCard {
  const cleanTitle = toSentenceCaseTitle(card.title);
  const sanitizePublicSourceUrl = (raw: string | null | undefined): string => {
    const safe = sanitizeSafeHttpUrl(raw);
    if (!safe || isPlaceholderUrl(safe) || isTemporaryGroundingUrl(safe) || isHomepageOnlyUrl(safe)) {
      return '';
    }
    return safe;
  };

  const sources: PublicResearchSource[] = (card.research?.fakta || [])
    .filter((f) => Boolean(f.teks?.trim() && f.sumber?.trim()))
    .map((f) => {
      const { nama, tahun } = extractSourceNameAndYear(f.sumber, f.tahun);
      return {
        teks: f.teks.trim(),
        sumber: tahun ? `${nama}, ${tahun}` : nama,
        nama,
        tahun,
        url: sanitizePublicSourceUrl(f.url),
      };
    });

  const structuredRefs: StructuredSourceRef[] = [];
  const seenRefKey = new Set<string>();
  for (const s of sources) {
    if (!s.nama) continue;
    const key = `${s.nama.toLowerCase()}|${s.tahun}|${s.url}`;
    if (seenRefKey.has(key)) continue;
    seenRefKey.add(key);
    structuredRefs.push({ nama: s.nama, tahun: s.tahun, url: s.url });
  }

  const firstTakeaway =
    (card.research?.takeaway || []).map((t) => t.trim()).find(Boolean) ||
    (card.slides || [])
      .find((s) => s.type === 'takeaway' || s.type === 'often_forgotten')
      ?.points?.find((p) => p.trim()) ||
    null;

  const normalizedSlides: DebateCarouselSlide[] = (card.slides || []).map((s, idx) => {
    const label = toSentenceCaseSlideLabel(
      s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d'
        ? s.campName || s.label
        : s.label,
      s.type
    );
    const slideSources =
      Array.isArray(s.sources) && s.sources.length > 0
        ? s.sources
            .map((ref) => ({
              nama: String(ref.nama || '').trim(),
              tahun: String(ref.tahun || '').trim(),
              url: sanitizePublicSourceUrl(ref.url),
            }))
            .filter((ref) => Boolean(ref.nama))
        : s.type === 'why_debated' && structuredRefs.length > 0
          ? structuredRefs.slice(0, 2)
          : undefined;

    return {
      id: s.id || `slide-${idx + 1}`,
      type: s.type,
      label,
      ...(isTeamSlideType(s.type) ? { campName: label } : {}),
      ...(s.type === 'cover' ? { heading: cleanTitle } : {}),
      ...(s.body ? { body: stripEmDashes(s.body.trim()) } : {}),
      ...(Array.isArray(s.points) && s.points.length > 0
        ? { points: s.points.map((p) => stripEmDashes(p.trim())).filter(Boolean) }
        : {}),
      ...(s.source ? { source: stripEmDashes(s.source) } : {}),
      ...(slideSources && slideSources.length > 0 ? { sources: slideSources } : {}),
      ...(Array.isArray(s.linkedOptionIds) && s.linkedOptionIds.length > 0
        ? { linkedOptionIds: [...s.linkedOptionIds] }
        : {}),
    };
  });

  const usedIcons = new Set<OptionIconName>();
  const normalizedOptions: DebatePollOption[] = (card.options || []).map((o, idx) => {
    const cleanOptLabel = stripEmDashes(o.label);
    const iconName = inferOptionIconName(cleanOptLabel, o.optionIcon, idx, usedIcons);
    usedIcons.add(iconName);
    return {
      id: o.id,
      label: cleanOptLabel,
      optionIcon: iconName,
    };
  });

  const alignedSlides = alignTeamSlidesToOptionOrder(normalizedSlides, normalizedOptions);
  const isSensitive = Boolean(card.isSensitive);

  return {
    id: card.id,
    slug: card.slug,
    category: normalizeDebateCategory(card.category),
    title: cleanTitle,
    context: stripEmDashes(card.context),
    narrative: stripEmDashes(card.narrative || card.context || ''),
    question: toSentenceCaseTitle(card.question || cleanTitle),
    options: normalizedOptions,
    allowMultiple: Boolean(card.allowMultiple),
    isScale: Boolean(card.isScale),
    isSponsored: Boolean(card.isSponsored && card.sponsorName),
    sponsorName: card.isSponsored && card.sponsorName ? card.sponsorName.trim() : null,
    isSensitive,
    commentCount: isSensitive ? 0 : Math.max(0, commentCount),
    coverImageUrl: card.coverImageUrl || null,
    coverImageAlt: card.coverImageAlt?.trim() || null,
    coverIsAiGenerated: Boolean(card.coverIsAiGenerated),
    coverNeedsPhoto: Boolean(card.coverNeedsPhoto || !card.coverImageUrl),
    stickerUrl: card.stickerUrl || null,
    stickerUrl2x: card.stickerUrl2x || null,
    stickerIsFallback: Boolean(card.stickerIsFallback),
    slides: alignedSlides,
    takeawayOneLiner: firstTakeaway ? stripEmDashes(firstTakeaway.trim()) : null,
    sources,
    totalVotes: Math.max(0, totalVotes),
    publishedAt: card.publishedAt || card.createdAt,
    isPollOfTheDay: Boolean(card.isPollOfTheDay),
    isClosed: card.status === 'archived',
    ...(card.isTest ? { isTest: true } : {}),
    ...(Array.isArray(card.tags) && card.tags.length > 0 ? { tags: [...card.tags] } : {}),
    ...(card.suggestedByNickname?.trim()
      ? { suggestedByNickname: card.suggestedByNickname.trim().slice(0, 30) }
      : {}),
  };
}

export interface DebatePollVoteRecord {
  voteId: string;
  cardId: string;
  anonymousId: string;
  userId: string | null;
  choice: string;
  displayedOptionOrder: string[];
  timeToVoteMs: number | null;
  isTooFast: boolean;
  isSuspicious: boolean;
  undoUsed?: boolean;
  fromRefPoll?: boolean;
  refPollSharer?: string | null;
  feedSource?: FeedSourceType | null;
  isAdminOrTest?: boolean;
  ageRange: string | null;
  province: string | null;
  islandGroup: 'Jawa' | 'Luar Jawa' | null;
  profession: string | null;
  gender: string | null;
  /** Total valid participants on this poll at the moment this vote was saved (including this vote). */
  participantCountAtVote?: number;
  /** True for historical votes backfilled at Koleksi launch (suppresses +N badge until a new vote arrives). */
  participantCountBackfilled?: boolean;
  /** True if user opened >= 1 context/reason slide before voting on this poll. */
  openedContextSlide?: boolean;
  /** Koleksi V2 eligibility: true if openedContextSlide OR timeToVoteMs >= 8000 (excluding sponsored & test polls). */
  qualifiesForKoleksi?: boolean;
  /** True for legacy votes backfilled as qualifying at Koleksi V2 rollout. */
  koleksiEligibilityBackfilled?: boolean;
  timestamp: string;
}

export interface KoleksiAnsweredPollOption {
  id: string;
  label: string;
  count: number;
  percentage: number;
}

export interface KoleksiAnsweredPollItem {
  pollId: string;
  slug: string;
  title: string;
  category: DebateCategory;
  votedAt: string; // ISO timestamp
  userChoice: string;
  userChoiceLabel: string;
  totalVotes: number;
  showPercentages: boolean;
  participantCountAtVote: number;
  participantCountNow: number;
  newParticipants: number;
  isBackfilled: boolean;
  qualifiesForKoleksi: boolean;
  options: KoleksiAnsweredPollOption[];
}

export interface KoleksiCardItem {
  id: import('./wargaKuriozCatalog').WargaCardId;
  order: number;
  name: string;
  categoryLabel: DebateCategory | 'Spesial';
  category: DebateCategory | null;
  kind: 'category' | 'special';
  bgColor: string;
  goldBgColor: string;
  assetUrl: string;
  tier: import('./wargaKuriozCatalog').WargaCardTier;
  qualifyingCount: number;
  targetForRegular: number;
  targetForGold: number | null;
  unlockedAt: string | null;
  goldUnlockedAt: string | null;
  lockedRequirementText: string;
  newParticipantsTotal: number;
  answeredPollsCount: number;
  answeredPolls: KoleksiAnsweredPollItem[];
}

export interface KoleksiCardUnlockEvent {
  cardId: import('./wargaKuriozCatalog').WargaCardId;
  name: string;
  categoryLabel: DebateCategory | 'Spesial';
  kind: 'category' | 'special';
  tier: 'regular' | 'gold';
  upgradedToGold: boolean;
  bgColor: string;
  goldBgColor: string;
  assetUrl: string;
}

export interface KoleksiPayload {
  ownedCount: number;
  totalCards: number;
  goldCount: number;
  unlockedCategoryCount: number;
  hasUnseenCard: boolean;
  shareCode: string | null;
  cards: KoleksiCardItem[];
  recentOwnedCards: KoleksiCardItem[];
}

export interface BehaviorVoteRecord {
  id: string;
  cardId: string;
  anonymousId: string;
  userId: string | null;
  attitudeChoice: string;
  behaviorChoice: string;
  timestamp: string;
}

export type BrandBriefStatus = 'Baru' | 'Dihubungi' | 'Draf' | 'Tayang' | 'Selesai' | 'Batal';

export const BRAND_BRIEF_STATUSES: readonly BrandBriefStatus[] = [
  'Baru',
  'Dihubungi',
  'Draf',
  'Tayang',
  'Selesai',
  'Batal',
] as const;

export type BrandTargetResponsesOption = '500' | '1000' | '2000' | 'belum_tahu';

export interface BrandBriefRecord {
  id: string;
  name: string;
  brandName: string;
  workEmail: string;
  whatsapp: string;
  inquiry: string;
  targetResponses: BrandTargetResponsesOption;
  consentAccepted: boolean;
  status: BrandBriefStatus;
  internalNotes: string;
  linkedCardId: string | null;
  notifiedEmail: string;
  emailNotificationStatus: 'sent' | 'logged';
  createdAt: string;
  updatedAt: string;
}

export interface BrandWaitlistRecord {
  id: string;
  name: string;
  email: string;
  category: string;
  createdAt: string;
}

export interface PublicSiteBrandInfo {
  companyLegalName: string;
  brandContactEmail: string;
  pilotSlotsLeft: number;
  pricePerResponseIdr: number;
  minSponsoredPriceIdr: number;
  customResearchStartPriceIdr: number;
}

export interface DebateAdminSettings {
  categories: string[];
  ringanRatioPct: number;
  insightRatioPct: number;
  maxConsecutiveInsight: number;
  defaultDailyScheduleCount: number;
  defaultScheduleWibHours: string[];
  imageCostPerPhotoUsd: number;
  usdToIdrRate: number;
  imageMonthlyStats: Record<string, { count: number; estimatedUsd: number }>;
  companyLegalName: string;
  brandContactEmail: string;
  pilotSlotsLeft: number;
  pricePerResponseIdr: number;
  minSponsoredPriceIdr: number;
  customResearchStartPriceIdr: number;
}

export const DEFAULT_DEBATE_ADMIN_SETTINGS: DebateAdminSettings = {
  categories: [...DEFAULT_DEBATE_CATEGORIES],
  ringanRatioPct: 70,
  insightRatioPct: 30,
  maxConsecutiveInsight: 2,
  defaultDailyScheduleCount: 5,
  defaultScheduleWibHours: ['07:00', '11:00', '15:00', '19:00', '21:00'],
  imageCostPerPhotoUsd: 0.039,
  usdToIdrRate: 16200,
  imageMonthlyStats: {},
  companyLegalName: 'PT Digitalisasi Bisnis Indonesia',
  brandContactEmail: 'brand@kurioz.id',
  pilotSlotsLeft: 10,
  pricePerResponseIdr: 1000,
  minSponsoredPriceIdr: 500000,
  customResearchStartPriceIdr: 3500000,
};

// ================= HELPERS =================

export function stripEmojisFromText(text: string): string {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const stripLeadingAndAllEmojis = stripEmojisFromText;

export function generateDebateSlug(title: string, idSuffix?: string): string {
  const base = stripEmojisFromText(title)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  const tail = idSuffix ? `-${idSuffix.slice(-6)}` : '';
  return `${base || 'kartu-kurioz'}${tail}`;
}

export const createDebateSlug = generateDebateSlug;

const LEGACY_CATEGORY_ALIASES: Record<string, string> = {
  'makanan & kebiasaan': 'Makanan',
  'kota & kerja': 'Kerja',
  'uang & etika sosial': 'Keuangan',
  uang: 'Keuangan',
  'harga & belanja': 'Belanja',
  'keuangan & proteksi': 'Keuangan',
  'mobilitas & gaya hidup': 'Mobilitas',
  'budaya internet & hiburan': 'Hiburan',
  'pendidikan & keluarga': 'Keluarga',
  'teknologi & layanan': 'Teknologi',
  'nilai & brand': 'Gaya Hidup',
  brand: 'Gaya Hidup',
  'gaya hidup': 'Gaya Hidup',
};

export function normalizeDebateCategory(
  rawInput: string,
  categories: string[] = DEFAULT_DEBATE_CATEGORIES
): string {
  const cleaned = stripEmojisFromText(rawInput)
    .replace(/^#+\s*/, '')
    .replace(/^kategori\s*[:\-]\s*/i, '')
    .trim();
  if (!cleaned) return categories[0] || 'Makanan';
  const lower = cleaned.toLowerCase();
  if (LEGACY_CATEGORY_ALIASES[lower]) {
    return LEGACY_CATEGORY_ALIASES[lower];
  }
  const exact = categories.find((c) => c.toLowerCase() === lower);
  if (exact) return LEGACY_CATEGORY_ALIASES[exact.toLowerCase()] || exact;
  if (/makan|bubur|kopi|kuliner|kebiasaan|nasi|mie|martabak/.test(lower)) return 'Makanan';
  if (/keuangan|asuransi|proteksi|investasi|nabung|tabungan|kredit|etika|patungan|utang|tip|amplop|sosial|uang/.test(lower)) return 'Keuangan';
  if (/kerja|kantor|wfh|wfo|kota|gaji|karir|lembur|boss|rapat/.test(lower)) return 'Kerja';
  if (/pendidikan|sekolah|kuliah|keluarga|anak|orang tua|nikah/.test(lower)) return 'Keluarga';
  if (/internet|hiburan|medsos|sosmed|film|musik|viral|konten/.test(lower)) return 'Hiburan';
  if (/harga|belanja|diskon|promo|ongkir|marketplace|paylater/.test(lower)) return 'Belanja';
  if (/mobilitas|transport|ojol|mobil|motor|travel|liburan/.test(lower)) return 'Mobilitas';
  if (/gaya hidup|nilai|brand|merek|lokal|lingkungan|ramah|boikot|baju|pakaian|sabun/.test(lower)) return 'Gaya Hidup';
  if (/teknologi|ai|aplikasi|layanan|digital|privasi|langganan/.test(lower)) return 'Teknologi';
  const partial = categories.find(
    (c) => lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower)
  );
  if (partial) return LEGACY_CATEGORY_ALIASES[partial.toLowerCase()] || partial;
  return cleaned.length <= 24 ? cleaned : categories[0] || 'Makanan';
}

export const matchDebateCategory = normalizeDebateCategory;

export function inferIndustryCategory(text: string): IndustryCategory {
  const lower = text.toLowerCase();
  if (/paylater|dompet digital|e-wallet|qris|pinjol|bank|fintech|transfer|kartu kredit|investasi/.test(lower)) return 'Fintech';
  if (/asuransi|bpjs|proteksi|klaim|kesehatan jiwa/.test(lower)) return 'Asuransi';
  if (/mobil|motor|kendaraan|ev|listrik|bbm|parkir|ojol|bensin/.test(lower)) return 'Otomotif';
  if (/travel|liburan|hotel|pesawat|tiket|staycation|wisata/.test(lower)) return 'Travel';
  if (/kopi|cafe|kafe|restoran|warung|bubur|makan|minum|gofood|f&b/.test(lower)) return 'F&B';
  if (/sabun|deterjen|sampo|skincare|snack|kemasan|ramah lingkungan|supermarket|minimarket/.test(lower)) return 'FMCG';
  if (/belanja|marketplace|e-commerce|toko|mall|baju|fashion|brand lokal|ongkir/.test(lower)) return 'Ritel';
  if (/ai|aplikasi|streaming|langganan|hp|gadget|internet|wifi|cloud|software/.test(lower)) return 'Teknologi';
  return 'Lainnya';
}

export function detectIsScaleOptions(options: DebatePollOption[]): boolean {
  if (options.length < 2) return false;
  const labels = options.map((o) => o.label.toLowerCase());
  const scaleMatches = labels.filter((l) =>
    /(\d+\s*[-–]\s*\d+|<\s*\d+|>\s*\d+|\d+%|di bawah \d+|di atas \d+|tidak pernah|jarang|kadang|sering|selalu|sangat tidak|sangat setuju|rp\s?\d)/.test(
      l
    )
  ).length;
  return scaleMatches >= Math.ceil(options.length * 0.6);
}

export const MAX_SLIDE_CHARS = 170;
export const MAX_SLIDE_POINTS = 3;
export const CAROUSEL_360_INNER_HEIGHT_PX = 203; // 308px width -> 231px 4:3 height minus 28px vertical padding

const TEAM_SLIDE_TYPES: DebateSlideType[] = ['side_a', 'side_b', 'side_c', 'side_d'];

export function isTeamSlideType(type: DebateSlideType): boolean {
  return type === 'side_a' || type === 'side_b' || type === 'side_c' || type === 'side_d';
}

export function getSlideCharacterCount(slide: DebateCarouselSlide): number {
  if (slide.type === 'cover') return (slide.heading || '').trim().length;
  const parts: string[] = [];
  if (slide.body?.trim()) parts.push(slide.body.trim());
  if (Array.isArray(slide.points)) {
    for (const pt of slide.points) {
      if (pt?.trim()) parts.push(pt.trim());
    }
  }
  return parts.join(' ').length;
}

export interface Slide4x3FitResult {
  fits: boolean;
  charCount: number;
  pointCount: number;
  estimatedHeightPx: number;
  reason?: string;
}

/**
 * Estimates whether a text slide fits inside the strict 4:3 carousel box at 360px viewport
 * (carousel 308x231px, inner text box 276x203px) with zero scrolling and zero clipping,
 * while keeping the 13px source line fully visible.
 */
export function checkSlideFits4x3At360px(slide: DebateCarouselSlide): Slide4x3FitResult {
  if (slide.type === 'cover') {
    return {
      fits: true,
      charCount: (slide.heading || '').trim().length,
      pointCount: 0,
      estimatedHeightPx: 120,
    };
  }

  const body = (slide.body || '').trim();
  const points = (slide.points || []).map((p) => p.trim()).filter(Boolean);
  const charCount = getSlideCharacterCount(slide);
  const pointCount = points.length;

  // Label (13px/16px) + 6px gap = 22px
  let estimatedHeightPx = 22;
  const LINE_HEIGHT_PX = 20;
  const BODY_CHARS_PER_LINE = 35;
  const POINT_CHARS_PER_LINE = 32;

  if (body) {
    const bodyLines = Math.max(1, Math.ceil(body.length / BODY_CHARS_PER_LINE));
    estimatedHeightPx += bodyLines * LINE_HEIGHT_PX;
    if (points.length > 0) estimatedHeightPx += 6;
  }

  if (points.length > 0) {
    points.forEach((pt, idx) => {
      const ptLines = Math.max(1, Math.ceil(pt.length / POINT_CHARS_PER_LINE));
      estimatedHeightPx += ptLines * LINE_HEIGHT_PX;
      if (idx > 0) estimatedHeightPx += 6;
    });
  }

  const clickableSources = (slide.sources || []).filter((s) => Boolean(s.nama?.trim() && s.url?.trim()));
  const sourceDisplayText =
    clickableSources.length > 0
      ? `Sumber: ${clickableSources.map((s) => (s.tahun ? `${s.nama}, ${s.tahun}` : s.nama)).join(' ')}`
      : slide.source?.trim()
        ? `Sumber: ${slide.source.trim()}`
        : '';

  if (sourceDisplayText) {
    const sourceLines = Math.max(1, Math.ceil(sourceDisplayText.length / 37));
    // margin-top 6px + padding-top 8px + border 1px + 17px per line
    estimatedHeightPx += 15 + sourceLines * 17;
  }

  if (pointCount > MAX_SLIDE_POINTS) {
    return {
      fits: false,
      charCount,
      pointCount,
      estimatedHeightPx,
      reason: `Melebihi batas ${MAX_SLIDE_POINTS} poin (${pointCount} poin).`,
    };
  }
  if (charCount > MAX_SLIDE_CHARS) {
    return {
      fits: false,
      charCount,
      pointCount,
      estimatedHeightPx,
      reason: `Melebihi batas ${MAX_SLIDE_CHARS} karakter (${charCount} karakter).`,
    };
  }
  if (estimatedHeightPx > CAROUSEL_360_INNER_HEIGHT_PX) {
    return {
      fits: false,
      charCount,
      pointCount,
      estimatedHeightPx,
      reason: `Perkiraan tinggi teks (${estimatedHeightPx}px) melampaui ruang 4:3 di layar 360px (${CAROUSEL_360_INNER_HEIGHT_PX}px).`,
    };
  }

  return {
    fits: true,
    charCount,
    pointCount,
    estimatedHeightPx,
  };
}

/**
 * Resolves the poll option ID that a team slide belongs to, preferring explicit
 * `linkedOptionIds[0]`, then keyword overlap with option labels, then slide type / index.
 */
export function resolveTeamSlideOptionId(
  slide: DebateCarouselSlide,
  teamIndex: number,
  options: DebatePollOption[]
): string | null {
  if (!options.length) return null;
  const validIds = new Set(options.map((o) => o.id.toUpperCase()));
  const explicit = slide.linkedOptionIds?.[0]?.trim().toUpperCase();
  if (explicit && validIds.has(explicit)) return explicit;

  // Try matching by slide type letter (side_a -> A, etc.) only if option IDs match
  const typeIdx = TEAM_SLIDE_TYPES.indexOf(slide.type);
  if (typeIdx >= 0 && options[typeIdx]) {
    return options[typeIdx].id.toUpperCase();
  }

  return options[teamIndex]?.id.toUpperCase() || null;
}

/**
 * Aligns team slides (`side_a`..`side_d`) to match `targetOptions` order 1:1.
 * Used both on the backend (canonical option order) and on the frontend
 * (when options are shuffled per user, team slides shuffle in the EXACT SAME order).
 */
export function alignTeamSlidesToOptionOrder(
  slides: DebateCarouselSlide[],
  targetOptions: DebatePollOption[],
  baseOptions?: DebatePollOption[]
): DebateCarouselSlide[] {
  if (!Array.isArray(slides) || slides.length === 0 || !Array.isArray(targetOptions) || targetOptions.length === 0) {
    return slides;
  }

  const refOptions = baseOptions && baseOptions.length > 0 ? baseOptions : targetOptions;
  const teamSlotIndices: number[] = [];
  const teamSlides: DebateCarouselSlide[] = [];

  slides.forEach((s, idx) => {
    if (isTeamSlideType(s.type)) {
      teamSlotIndices.push(idx);
      teamSlides.push(s);
    }
  });

  if (teamSlides.length === 0) return slides;

  const slideByOptionId = new Map<string, DebateCarouselSlide>();
  const unmatchedSlides: DebateCarouselSlide[] = [];

  teamSlides.forEach((slide, tIdx) => {
    const resolvedId = resolveTeamSlideOptionId(slide, tIdx, refOptions);
    if (resolvedId && !slideByOptionId.has(resolvedId)) {
      slideByOptionId.set(resolvedId, slide);
    } else {
      unmatchedSlides.push(slide);
    }
  });

  const reorderedTeams: DebateCarouselSlide[] = [];
  const usedSlides = new Set<DebateCarouselSlide>();

  for (const opt of targetOptions) {
    const match = slideByOptionId.get(opt.id.toUpperCase());
    if (match && !usedSlides.has(match)) {
      usedSlides.add(match);
      reorderedTeams.push({
        ...match,
        linkedOptionIds: [opt.id],
      });
    }
  }

  for (const s of teamSlides) {
    if (!usedSlides.has(s)) {
      usedSlides.add(s);
      reorderedTeams.push(s);
    }
  }

  const result = [...slides];
  teamSlotIndices.forEach((slotIdx, orderIdx) => {
    const teamSlide = reorderedTeams[orderIdx];
    if (teamSlide) {
      result[slotIdx] = {
        ...teamSlide,
        type: TEAM_SLIDE_TYPES[orderIdx] || 'side_d',
      };
    }
  });

  return result;
}

/**
 * Checks whether a card's team slides match `options` in exact 1:1 order.
 */
export function checkTeamSlideOrderMatchesOptions(
  slides: DebateCarouselSlide[],
  options: DebatePollOption[]
): { matches: boolean; reason?: string } {
  const nonEmptyOptions = options.filter((o) => o.label.trim().length > 0);
  const sideSlides = slides.filter((s) => isTeamSlideType(s.type));
  if (sideSlides.length === 0) return { matches: true };

  if (sideSlides.length !== nonEmptyOptions.length) {
    return {
      matches: false,
      reason: `Jumlah slide Tim (${sideSlides.length}) tidak sama dengan jumlah opsi poll (${nonEmptyOptions.length}).`,
    };
  }

  for (let i = 0; i < nonEmptyOptions.length; i += 1) {
    const opt = nonEmptyOptions[i];
    const slide = sideSlides[i];
    const linked = slide.linkedOptionIds?.[0]?.trim().toUpperCase();
    if (!linked) {
      return {
        matches: false,
        reason: `Slide Tim ke-${i + 1} ("${slide.label}") belum terhubung ke Opsi ${opt.id}. Klik "Urutkan slide tim sesuai opsi" atau "Terapkan Riset ke Slide Carousel".`,
      };
    }
    if (linked !== opt.id.toUpperCase()) {
      return {
        matches: false,
        reason: `Urutan slide Tim tidak cocok dengan urutan opsi: slide Tim ke-${i + 1} ("${slide.label}") terhubung ke Opsi ${linked}, seharusnya Opsi ${opt.id} ("${opt.label}").`,
      };
    }
  }

  return { matches: true };
}

function trimSentenceCleanly(text: string, maxChars: number): string {
  const clean = stripEmojisFromText(text).trim();
  if (clean.length <= maxChars) return clean;
  // Try cutting at last sentence boundary first
  const slice = clean.slice(0, maxChars);
  const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('? '), slice.lastIndexOf('! '));
  if (lastPeriod >= Math.floor(maxChars * 0.55)) {
    return slice.slice(0, lastPeriod + 1).trim();
  }
  // Cut at clause separator (comma/semicolon/dash) or clean word boundary
  const lastClause = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '), slice.lastIndexOf('—'), slice.lastIndexOf(' - '));
  if (lastClause >= Math.floor(maxChars * 0.6)) {
    const candidate = slice.slice(0, lastClause).trim().replace(/[,;:\-—]+$/, '');
    return /[.?!]$/.test(candidate) ? candidate : `${candidate}.`;
  }
  const lastSpace = slice.lastIndexOf(' ');
  const wordCut = (lastSpace > 20 ? slice.slice(0, lastSpace) : slice).trim().replace(/[,;:\-—]+$/, '');
  return /[.?!]$/.test(wordCut) ? wordCut : `${wordCut}.`;
}

/**
 * Safely condenses an existing slide (used for legacy DB cards during migration)
 * so it strictly fits 4:3 at 360px (<= 170 chars, <= 3 points, zero clipping, zero templates).
 */
export function condenseSlideToFit4x3(slide: DebateCarouselSlide): DebateCarouselSlide {
  if (slide.type === 'cover') return slide;
  let candidate: DebateCarouselSlide = {
    ...slide,
    ...(slide.body ? { body: stripEmojisFromText(slide.body) } : {}),
    ...(Array.isArray(slide.points)
      ? {
          points: slide.points
            .map((p) => stripEmojisFromText(p))
            .filter(Boolean)
            .slice(0, MAX_SLIDE_POINTS),
        }
      : {}),
  };

  if (checkSlideFits4x3At360px(candidate).fits) return candidate;

  // If slide has both body and points and doesn't fit, keep concise points (or body if why_debated has fact in points)
  if (candidate.body && candidate.points && candidate.points.length > 0) {
    const pointsOnly: DebateCarouselSlide = { ...candidate };
    delete pointsOnly.body;
    if (checkSlideFits4x3At360px(pointsOnly).fits) return pointsOnly;
    candidate = pointsOnly;
  }

  // If 3 points overflow, keep first 2 points
  if (candidate.points && candidate.points.length > 2) {
    const twoPts: DebateCarouselSlide = { ...candidate, points: candidate.points.slice(0, 2) };
    if (checkSlideFits4x3At360px(twoPts).fits) return twoPts;
    candidate = twoPts;
  }

  const hasSource = Boolean(
    (candidate.sources && candidate.sources.length > 0) || candidate.source?.trim()
  );
  const budget = hasSource ? 138 : 158;

  if (candidate.points && candidate.points.length > 0) {
    const perPointBudget = Math.max(
      52,
      Math.floor((budget - (candidate.points.length - 1)) / candidate.points.length)
    );
    const trimmedPts = candidate.points.map((pt) => trimSentenceCleanly(pt, perPointBudget));
    const nextSlide: DebateCarouselSlide = { ...candidate, points: trimmedPts };
    if (checkSlideFits4x3At360px(nextSlide).fits) return nextSlide;

    // Last resort for multi-point overflow: keep the single strongest point within budget
    return {
      ...candidate,
      points: [trimSentenceCleanly(candidate.points[0], budget)],
    };
  }

  if (candidate.body) {
    return {
      ...candidate,
      body: trimSentenceCleanly(candidate.body, budget),
    };
  }

  return candidate;
}

export function hasUnsourcedStatClaim(text: string): boolean {
  const s = String(text || '');
  if (/\b\d+(?:[.,]\d+)?\s*(?:%|persen)\b/i.test(s)) return true;
  if (/\b(survei|riset|studi|menurut data|data bps|laporan\s+\w+)\b[^.?!]{0,80}\b\d+/i.test(s)) {
    return true;
  }
  return false;
}

/**
 * Slide Builder (strict 4:3 fit <= 170 chars, <= 3 points, team slide order == option order):
 * - Slide 1: Cover (title appears ONCE on cover)
 * - Slide 2: "Kenapa ramai dibahas" (concise <=170 chars, structured clickable sources, NO repeated card title)
 * - Team slides: ONE slide per poll option in EXACT same order as options (never merged!), linkedOptionIds stamped
 * - Final slide: "Yang perlu kamu tahu" (<=170 chars, NO "Hal praktis sebelum menentukan pilihan" subtitle)
 */
export function buildSlidesFromResearch(params: {
  title: string;
  narrative: string;
  research: DebateCardResearch;
  options?: DebatePollOption[];
}): DebateCarouselSlide[] {
  const slides: DebateCarouselSlide[] = [];
  const cleanTitle = toSentenceCaseTitle(params.title);
  const res = params.research;

  // Slide 1: Cover
  slides.push({
    id: 'slide-1',
    type: 'cover',
    label: 'Cover',
    heading: cleanTitle,
  });

  // Slide 2: Konteks (must fit strict 4:3 at 360px, <= 170 chars, source visible)
  const validFacts = (res.fakta || []).filter((f) => Boolean(f.teks?.trim())).slice(0, 2);
  const toRef = (f: ResearchFactItem): StructuredSourceRef | null => {
    const url = sanitizeSafeHttpUrl(f.url);
    const { nama, tahun } = extractSourceNameAndYear(f.sumber || '', f.tahun);
    if (!nama || !url) return null;
    return { nama, tahun, url };
  };

  const pemicu = stripEmDashes(stripEmojisFromText(res.pemicuTerkini || params.narrative)).trim();
  const primaryFact = validFacts[0];
  const secondaryFact = validFacts[1];

  if (primaryFact) {
    const factText = stripEmDashes(stripEmojisFromText(primaryFact.teks));
    const ref1 = toRef(primaryFact);
    const ref2 = secondaryFact ? toRef(secondaryFact) : null;
    const fact2Text = secondaryFact ? stripEmDashes(stripEmojisFromText(secondaryFact.teks)) : '';

    const pemicuPlusFact1: DebateCarouselSlide = {
      id: 'slide-2',
      type: 'why_debated',
      label: 'Konteks',
      body: pemicu,
      points: [factText],
      source: ref1 ? (ref1.tahun ? `${ref1.nama}, ${ref1.tahun}` : ref1.nama) : primaryFact.sumber || null,
      ...(ref1 ? { sources: [ref1] } : {}),
    };

    const twoFactsRefs = [ref1, ref2].filter((r): r is StructuredSourceRef => Boolean(r));
    const twoFactsSlide: DebateCarouselSlide = {
      id: 'slide-2',
      type: 'why_debated',
      label: 'Konteks',
      points: fact2Text ? [factText, fact2Text] : [factText],
      source: twoFactsRefs.map((r) => (r.tahun ? `${r.nama}, ${r.tahun}` : r.nama)).join(' · ') || null,
      ...(twoFactsRefs.length > 0 ? { sources: twoFactsRefs } : {}),
    };

    const oneFactSlide: DebateCarouselSlide = {
      id: 'slide-2',
      type: 'why_debated',
      label: 'Konteks',
      body: factText,
      source: ref1 ? (ref1.tahun ? `${ref1.nama}, ${ref1.tahun}` : ref1.nama) : primaryFact.sumber || null,
      ...(ref1 ? { sources: [ref1] } : {}),
    };

    if (pemicu && checkSlideFits4x3At360px(pemicuPlusFact1).fits) {
      slides.push(pemicuPlusFact1);
    } else if (fact2Text && checkSlideFits4x3At360px(twoFactsSlide).fits) {
      slides.push(twoFactsSlide);
    } else {
      slides.push(oneFactSlide);
    }
  } else {
    slides.push({
      id: 'slide-2',
      type: 'why_debated',
      label: 'Konteks',
      body: pemicu,
      source: null,
    });
  }

  // Team slides: 1 slide per poll option, ordered IDENTICALLY to options!
  const validArgs = (res.argumenPerOpsi || []).filter(
    (a) => Boolean(a.teamName?.trim()) && Array.isArray(a.alasan) && a.alasan.some((x) => x.trim())
  );

  const orderedArgs: OptionArgumentItem[] = [];
  if (Array.isArray(params.options) && params.options.length > 0) {
    const byId = new Map(validArgs.map((a) => [a.optionId.toUpperCase(), a]));
    for (const opt of params.options) {
      const match = byId.get(opt.id.toUpperCase());
      if (match) orderedArgs.push(match);
    }
    for (const a of validArgs) {
      if (!orderedArgs.some((o) => o.optionId.toUpperCase() === a.optionId.toUpperCase())) {
        orderedArgs.push(a);
      }
    }
  } else {
    orderedArgs.push(...validArgs);
  }

  // Equalize bullet count across all teams (max 3 points, prefer 2 concise points so every slide <= 170 chars)
  const minTeamPoints =
    orderedArgs.length > 0
      ? Math.max(
          1,
          Math.min(
            2,
            ...orderedArgs.map((a) => a.alasan.filter((p) => p.trim().length > 0).length)
          )
        )
      : 2;

  orderedArgs.slice(0, 4).forEach((arg, idx) => {
    const formattedTeam = toSentenceCaseTeamName(arg.teamName);
    const cleanedPts = arg.alasan
      .map((p) => stripEmDashes(stripEmojisFromText(p)))
      .filter(Boolean)
      .slice(0, Math.min(MAX_SLIDE_POINTS, minTeamPoints));
    slides.push({
      id: `slide-${slides.length + 1}`,
      type: TEAM_SLIDE_TYPES[idx] || 'side_d',
      label: formattedTeam,
      campName: formattedTeam,
      points: cleanedPts,
      linkedOptionIds: [arg.optionId.toUpperCase()],
    });
  });

  // Final Slide: Yang perlu kamu tahu (<= 170 chars, <= 3 points, NO "Hal praktis..." subtitle!)
  const takeawayPts = (res.takeaway || [])
    .map((t) => stripEmDashes(stripEmojisFromText(t)))
    .filter(Boolean)
    .slice(0, MAX_SLIDE_POINTS);
  if (takeawayPts.length > 0) {
    const twoPointTakeaway: DebateCarouselSlide = {
      id: `slide-${slides.length + 1}`,
      type: 'takeaway',
      label: 'Yang perlu kamu tahu',
      points: takeawayPts.slice(0, 2),
    };
    const finalPoints = checkSlideFits4x3At360px(twoPointTakeaway).fits
      ? takeawayPts.slice(0, 2)
      : [takeawayPts[0]];
    slides.push({
      id: `slide-${slides.length + 1}`,
      type: 'takeaway',
      label: 'Yang perlu kamu tahu',
      points: finalPoints,
    });
  }

  return slides;
}

// ================= STRICT ANTI-TEMPLATE & QUALITY VALIDATOR (BAGIAN A, B, D, G) =================

export interface DebateValidationIssue {
  code: string;
  severity: 'blocker' | 'warning';
  message: string;
}

export interface DebateValidationResult {
  validToPublish: boolean;
  blockers: DebateValidationIssue[];
  warnings: DebateValidationIssue[];
}

const SARA_AND_PARTY_BLOCK_PATTERNS: Array<{ re: RegExp; label: string }> = [
  {
    re: /\b(pdip|pdi-p|gerindra|golkar|pkb|nasdem|pks|pan|demokrat|psi|perindo|ppp|hanura|partai politik|pilpres|pilkada|capres|cawapres|caleg|koalisi|oposisi)\b/i,
    label: 'partai politik atau kandidat pemilu',
  },
  {
    re: /\b(kafir|murtad|penistaan agama|rasis|pribumi vs non|etnis tertentu|suku tertentu|anti islam|anti kristen|anti china|anti cina)\b/i,
    label: 'topik SARA yang memecah belah',
  },
];

const BANNED_TEMPLATE_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /alasan praktis yang membuat sebagian orang memilih/i, label: 'kalimat template alasan praktis' },
  { re: /pertimbangan utama bagi kubu yang condong ke/i, label: 'kalimat template pertimbangan utama' },
  { re: /dirasa lebih masuk akal dari sisi/i, label: 'kalimat template dirasa lebih masuk akal' },
  { re: /dianggap lebih nyaman/i, label: 'kalimat template dianggap lebih nyaman' },
  { re: /jalan tengah bagi yang memilih/i, label: 'kalimat template jalan tengah' },
  { re: /pilihan alternatif bagi yang merasa/i, label: 'kalimat template pilihan alternatif' },
  { re: /menyesuaikan situasi dan kebutuhan masing-masing/i, label: 'kalimat template umum' },
  { re: /topik sehari-hari yang memicu dua sudut pandang/i, label: 'kalimat template konteks' },
  { re: /\bjudul topik\b/i, label: 'placeholder "Judul topik"' },
  { re: /\bopsi\s+[a-d]\b/i, label: 'placeholder "Opsi A/B/C/D"' },
  { re: /\bopsi jawaban\s+[a-d]\b/i, label: 'placeholder "Opsi jawaban"' },
  { re: /\bsudut pandang\s+[a-d]\b/i, label: 'label generik "Sudut pandang A/B"' },
  { re: /\bkubu\s+[a-d]\b/i, label: 'label generik "Kubu A/B"' },
  { re: /\bpilihan\s+[a-d]\b/i, label: 'label generik "Pilihan A/B"' },
  { re: /\btopik perdebatan\b/i, label: 'placeholder "Topik Perdebatan"' },
  { re: /\b(memilih|condong ke|merasa)\s+["“][^"”]{2,45}["”]/i, label: 'kalimat yang mengutip nama opsi sebagai pengganti alasan nyata' },
];

const PUBLIC_FIGURE_OR_MINOR_PATTERNS: RegExp[] = [
  /\b(prabowo|jokowi|anies|ganjar|gibran|megawati|sby|ahok|ridwan kamil|erick thohir|sri mulyani|luhut|bahlil|raffi ahmad|deddy corbuzier)\b/i,
  /\b(anak di bawah umur|bocah \d+ tahun|siswa sd bernama|balita bernama)\b/i,
];

const LEADING_QUESTION_PATTERNS: RegExp[] = [
  /^\s*(bukankah|tidakkah|setujukah kamu bahwa|kenapa .* (buruk|parah|salah|jelek|bodoh))/i,
  /\b(jelas salah|pasti buruk|harus dilarang total|memang merugikan)\b/i,
];

const JUDGMENTAL_SLIDE_WORDS =
  /\b(aneh|bodoh|salah besar|jelas salah|jelas benar|paling benar|lebih baik pilih|kesimpulannya|seharusnya kamu|konyol|norak|lebay banget)\b/i;

const VALUE_ATTITUDE_TOPICS =
  /\b(ramah lingkungan|lingkungan|sampah|plastik|daur ulang|produk lokal|brand lokal|umkm lokal|hidup sehat|kesehatan|olahraga|diet|gula|boikot|etis|donasi|sedekah)\b/i;

const DANGLING_TEAM_LAST_WORDS = new Set([
  'di',
  'ke',
  'dari',
  'yang',
  'dan',
  'atau',
  'dengan',
  'untuk',
  'karena',
  'tapi',
  'kalau',
  'jika',
  'bila',
  'agar',
  'supaya',
  'seperti',
  'adalah',
  'ialah',
  'bahwa',
  'tetapi',
  'namun',
  'melainkan',
  'sedangkan',
  'sehingga',
  'meskipun',
  'walaupun',
  'secara',
  'tentang',
  'pada',
  'oleh',
  'saat',
  'ketika',
  'biar',
  'buat',
  'sama',
  'tergantung',
]);

export interface TeamNameValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates team names:
 * - Sentence case ("Tim on-cam seperlunya", "Tim tebal")
 * - Max 5 words, written intact (not sliced from option text)
 * - Cannot contain em dash, quotes, commas, slashes, or dangling conjunctions
 */
export function validateTeamName(rawName: string): TeamNameValidationResult {
  const cleaned = stripEmojisFromText(rawName || '').trim();
  if (!cleaned) {
    return { valid: false, reason: 'Nama tim wajib diisi.' };
  }

  if (cleaned.includes('—')) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" tidak boleh mengandung em dash (—).`,
    };
  }

  // Trailing punctuation: quote, comma, ellipsis, hyphen, colon, semicolon, slash, open brackets
  if (/[,"'“”‘’…\-–—:;/(\[]$/.test(cleaned) || /\.{2,}$/.test(cleaned)) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" berakhir dengan tanda baca/kutip atau kata terpotong. Tulis utuh maks. 5 kata (contoh: "Tim tanya dulu").`,
    };
  }

  // Any quotes or commas inside team name indicate copied/sliced option text
  if (/["“”‘’,]/.test(cleaned)) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" tidak boleh mengandung tanda kutip atau koma.`,
    };
  }

  // Slash separator makes awkward fragmented names like "Tim Lupa / Skip"
  if (/\//.test(cleaned)) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" tidak boleh memakai garis miring (/). Tulis nama tim utuh maks. 5 kata.`,
    };
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" terlalu pendek. Gunakan format "Tim ..." (2–5 kata utuh).`,
    };
  }
  if (words.length > 5) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" terdiri dari ${words.length} kata (maks. 5 kata, contoh: "Tim on-cam seperlunya", "Tim tanya dulu").`,
    };
  }

  const expectedSentenceCase = toSentenceCaseTeamName(cleaned);
  if (cleaned !== expectedSentenceCase) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" harus ditulis sentence case (contoh: "${expectedSentenceCase}").`,
    };
  }

  const lastWord = words[words.length - 1].toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!lastWord || lastWord.length === 1 || DANGLING_TEAM_LAST_WORDS.has(lastWord)) {
    return {
      valid: false,
      reason: `Nama tim "${cleaned}" tampak berakhir dengan kata terpotong ("${words[words.length - 1]}"). Tulis utuh maks. 5 kata.`,
    };
  }

  // Detect dangling half-word after hyphen like "Tim Ganti-" or "Tim Sat-S"
  if (lastWord.includes('-')) {
    const parts = lastWord.split('-');
    if (parts.some((p) => p.length < 2)) {
      return {
        valid: false,
        reason: `Nama tim "${cleaned}" tampak terpotong di tanda hubung. Tulis kata secara utuh.`,
      };
    }
  }

  return { valid: true };
}

function normalizeSentenceKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateDebateCard(input: {
  jenisKartu?: DebateCardKind;
  title: string;
  context: string;
  narrative?: string;
  question: string;
  options: DebatePollOption[];
  research?: DebateCardResearch | null;
  sourceLabel?: string | null;
  tujuanInsight?: string;
  pertanyaanPerilakuTerkait?: BehaviorFollowUpQuestion | null;
  slides?: DebateCarouselSlide[];
  coverImageUrl?: string | null;
  sponsorName?: string | null;
  targetStatus?: DebateCardStatus;
  factCheckApproved?: boolean;
  isNewPublish?: boolean;
}): DebateValidationResult {
  const blockers: DebateValidationIssue[] = [];
  const warnings: DebateValidationIssue[] = [];
  const jenisKartu = input.jenisKartu || 'RINGAN';
  const slides = input.slides || [];
  const narrativeText = (input.narrative ?? input.context ?? '').trim();
  const isPublishing =
    input.targetStatus === 'published' || input.targetStatus === 'scheduled';

  const fullText = [
    input.title,
    input.context,
    narrativeText,
    input.question,
    ...input.options.map((o) => o.label),
    ...slides.flatMap((s) => [
      s.label || '',
      s.heading || '',
      s.campName || '',
      s.body || '',
      ...(s.points || []),
    ]),
    ...(input.research?.argumenPerOpsi || []).flatMap((a) => [a.teamName, ...a.alasan]),
    ...(input.research?.takeaway || []),
  ].join(' ');

  // 1. BLOCKER: SARA / partai / kandidat
  for (const rule of SARA_AND_PARTY_BLOCK_PATTERNS) {
    if (rule.re.test(fullText)) {
      blockers.push({
        code: 'BLOCK_SARA_OR_POLITICS',
        severity: 'blocker',
        message: `DIBLOKIR: Konten mengandung ${rule.label}. Topik SARA, partai, dan kandidat tidak diperbolehkan di Kurioz.`,
      });
    }
  }

  // 2. BLOCKER (Bagian A — PRIORITAS TERTINGGI): Zero template / placeholder strings!
  for (const tpl of BANNED_TEMPLATE_PATTERNS) {
    if (tpl.re.test(fullText)) {
      blockers.push({
        code: 'BLOCK_TEMPLATE_PLACEHOLDER',
        severity: 'blocker',
        message: `DIBLOKIR: Terdeteksi ${tpl.label}. Semua teks kartu & slide harus berisi alasan nyata yang spesifik untuk topik.`,
      });
      break;
    }
  }

  // Also validate option label length (max 40 chars) without silent truncation (R1)
  const nonEmptyOptions = input.options.filter((o) => o.label.trim().length > 0);
  for (const opt of nonEmptyOptions) {
    if (opt.label.trim().length > MAX_OPTION_LABEL_CHARS) {
      warnings.push({
        code: `WARN_OPTION_LABEL_TOO_LONG_${opt.id}`,
        severity: 'warning',
        message: `Label opsi ${opt.id} melebihi ${MAX_OPTION_LABEL_CHARS} karakter (${opt.label.trim().length} karakter). Ringkas agar tetap utuh dan tidak terpotong.`,
      });
    }
  }
  if (nonEmptyOptions.length > 0 && slides.length > 0) {
    const allSlidePoints = slides.flatMap((s) => s.points || []);
    const quotesOptionAsTemplate = allSlidePoints.some((pt) =>
      nonEmptyOptions.some((o) => {
        const escaped = o.label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return escaped.length >= 3 && new RegExp(`["“]${escaped}["”]`, 'i').test(pt);
      })
    );
    if (quotesOptionAsTemplate && !blockers.some((b) => b.code === 'BLOCK_TEMPLATE_PLACEHOLDER')) {
      blockers.push({
        code: 'BLOCK_QUOTED_OPTION_TEMPLATE',
        severity: 'blocker',
        message:
          'DIBLOKIR: Poin slide tidak boleh mengutip label opsi dalam tanda kutip sebagai pengganti alasan nyata.',
      });
    }
  }

  // 2b. BLOCKER (P0 #3): Title must NEVER contain internal labels "RINGAN", "INSIGHT", "Opsi A/B"
  if (/\b(RINGAN|INSIGHT)\b/i.test(input.title)) {
    blockers.push({
      code: 'BLOCK_INTERNAL_LABEL_IN_TITLE',
      severity: 'blocker',
      message:
        'DIBLOKIR: Judul tidak boleh mengandung label internal "RINGAN" atau "INSIGHT". Jenis kartu hanya disimpan sebagai field internal.',
    });
  }

  // 2c. BLOCKER: Title must NOT start with "Tim"
  if (/^\s*tim\b/i.test(input.title)) {
    blockers.push({
      code: 'BLOCK_TITLE_STARTS_WITH_TIM',
      severity: 'blocker',
      message:
        'DIBLOKIR: Judul kartu tidak boleh diawali kata "Tim". Gunakan nama pilihan yang cocok dengan label opsi.',
    });
  }

  // 3. BLOCKER (Bagian A): Identical sentences across different viewpoint slides
  const sideSlides = slides.filter((s) => isTeamSlideType(s.type));
  if (sideSlides.length >= 2) {
    const seenAcrossSides = new Map<string, string>();
    let foundDuplicate = false;
    for (const slide of sideSlides) {
      for (const pt of slide.points || []) {
        const norm = normalizeSentenceKey(pt);
        if (norm.length < 8) continue;
        const prevSlideId = seenAcrossSides.get(norm);
        if (prevSlideId && prevSlideId !== slide.id) {
          foundDuplicate = true;
          break;
        }
        seenAcrossSides.set(norm, slide.id);
      }
      if (foundDuplicate) break;
    }
    if (foundDuplicate) {
      blockers.push({
        code: 'BLOCK_DUPLICATE_SIDE_POINTS',
        severity: 'blocker',
        message:
          'DIBLOKIR: Ditemukan kalimat yang identik antar sudut pandang kubu. Setiap kubu wajib punya alasan nyata yang berbeda.',
      });
    }
  }

  // 3b. BLOCKER (Item 1 — STRICT ON SAVE & PUBLISH): Team slide order MUST match poll option order 1:1
  if (sideSlides.length > 0 && nonEmptyOptions.length >= 2) {
    const orderCheck = checkTeamSlideOrderMatchesOptions(slides, nonEmptyOptions);
    if (!orderCheck.matches) {
      blockers.push({
        code: 'BLOCK_TEAM_SLIDES_ORDER_MISMATCH',
        severity: 'blocker',
        message: `DIBLOKIR: ${orderCheck.reason || 'Urutan slide Tim wajib sama persis dengan urutan opsi poll.'}`,
      });
    }
  }

  // 3c. BLOCKER (P1 #1): Team names must be max 3 words, written intact (no truncated words, quotes, or commas)
  const checkedTeamNames = new Set<string>();
  for (const slide of sideSlides) {
    const teamLabel = (slide.campName || slide.label || '').trim();
    if (!teamLabel || checkedTeamNames.has(teamLabel)) continue;
    checkedTeamNames.add(teamLabel);
    const check = validateTeamName(teamLabel);
    if (!check.valid) {
      blockers.push({
        code: `BLOCK_INVALID_TEAM_NAME_${slide.id}`,
        severity: 'blocker',
        message: `DIBLOKIR: ${check.reason}`,
      });
    }
  }
  for (const arg of input.research?.argumenPerOpsi || []) {
    const teamLabel = (arg.teamName || '').trim();
    if (!teamLabel || checkedTeamNames.has(teamLabel)) continue;
    checkedTeamNames.add(teamLabel);
    const check = validateTeamName(teamLabel);
    if (!check.valid) {
      blockers.push({
        code: `BLOCK_INVALID_RESEARCH_TEAM_NAME_${arg.optionId}`,
        severity: 'blocker',
        message: `DIBLOKIR: ${check.reason}`,
      });
    }
  }

  // 4. Required content checks (block publishing/scheduling if empty or incomplete!)
  if (!input.title.trim()) {
    blockers.push({
      code: 'EMPTY_TITLE',
      severity: 'blocker',
      message: 'Judul topik wajib diisi.',
    });
  } else if (!input.title.trim().endsWith('?')) {
    blockers.push({
      code: 'BLOCK_TITLE_NOT_QUESTION',
      severity: 'blocker',
      message: 'DIBLOKIR: Judul kartu wajib berbentuk pertanyaan dan diakhiri tanda tanya (?).',
    });
  }
  if (fullText.includes('—')) {
    blockers.push({
      code: 'BLOCK_EM_DASH',
      severity: 'blocker',
      message: 'DIBLOKIR: Konten mengandung tanda pisah panjang (—). Ganti dengan koma atau titik.',
    });
  }
  if (!input.question.trim()) {
    blockers.push({
      code: 'EMPTY_QUESTION',
      severity: 'blocker',
      message: 'Pertanyaan polling wajib diisi.',
    });
  }
  if (nonEmptyOptions.length < 2 || nonEmptyOptions.length > 4) {
    blockers.push({
      code: 'OPTION_COUNT',
      severity: 'blocker',
      message: 'Kartu harus memiliki 2–4 opsi jawaban yang terisi.',
    });
  }

  // Verified sources with real clickable URLs
  const validUrlFacts = (input.research?.fakta || []).filter(
    (f) => Boolean(f.teks?.trim() && f.sumber?.trim() && sanitizeSafeHttpUrl(f.url))
  );
  const slideUrlSources = slides.flatMap((s) =>
    (s.sources || []).filter((ref) => Boolean(ref.nama?.trim() && sanitizeSafeHttpUrl(ref.url)))
  );
  const totalClickableSources = validUrlFacts.length + slideUrlSources.length;

  // Check if narrative or any slide quotes stats/percentages without clickable URL source (P0 #4)
  const statCandidateText = [
    narrativeText,
    ...slides.filter((s) => s.type !== 'cover').flatMap((s) => [s.body || '', ...(s.points || [])]),
  ].join(' ');
  const containsStatClaim = hasUnsourcedStatClaim(statCandidateText);

  if (isPublishing) {
    // P0 #3: Kartu tanpa foto cover TIDAK BOLEH terbit
    if (!String(input.coverImageUrl || '').trim()) {
      blockers.push({
        code: 'BLOCK_MISSING_COVER_PHOTO',
        severity: 'blocker',
        message:
          'Perlu foto: Kartu tanpa foto cover tidak boleh terbit. Klik "Generate ulang" atau unggah foto terlebih dahulu.',
      });
    }

    if (!narrativeText || narrativeText.split(/\s+/).filter(Boolean).length < 6) {
      blockers.push({
        code: 'EMPTY_NARRATIVE',
        severity: 'blocker',
        message:
          'DIBLOKIR: Narasi singkat di kartu (maks. 2 kalimat) wajib diisi sebelum terbit.',
      });
    }
    if (slides.length < 4) {
      blockers.push({
        code: 'INCOMPLETE_SLIDES',
        severity: 'blocker',
        message:
          'DIBLOKIR: Carousel belum lengkap (minimal 4 slide berisi konten nyata). Jalankan "Bantu AI (Riset)" atau lengkapi slide.',
      });
    } else {
      const hasEmptySlide = slides.some((s) => {
        if (s.type === 'cover') return !(s.heading || input.title).trim();
        if (s.type === 'why_debated') return !s.body?.trim() && !(s.points && s.points.some((p) => p.trim()));
        return !(s.points && s.points.filter((p) => p.trim().length > 0).length >= 1);
      });
      if (hasEmptySlide) {
        blockers.push({
          code: 'EMPTY_SLIDE_CONTENT',
          severity: 'blocker',
          message: 'DIBLOKIR: Ada slide carousel yang masih kosong. Lengkapi semua slide sebelum terbit.',
        });
      }
      if (sideSlides.length < nonEmptyOptions.length) {
        blockers.push({
          code: 'TEAM_SLIDES_MISMATCH_OPTIONS',
          severity: 'blocker',
          message: `DIBLOKIR: Jumlah slide tim (${sideSlides.length}) harus sama dengan jumlah opsi (${nonEmptyOptions.length}) dan berurutan tanpa digabung.`,
        });
      }
    }

    // P0 #4: Stat/percentage without clickable URL source -> Perlu sumber (cannot publish)
    if (containsStatClaim && totalClickableSources === 0) {
      blockers.push({
        code: 'NEEDS_SOURCE',
        severity: 'blocker',
        message:
          'Perlu sumber: Teks memuat angka persentase/statistik tanpa sumber ber-URL yang bisa diklik. Tambahkan sumber (nama, tahun, URL) atau hapus angkanya.',
      });
    }

    // Bagian G: Kartu INSIGHT wajib punya minimal 1 fakta bersumber ber-URL
    if (jenisKartu === 'INSIGHT' && totalClickableSources === 0) {
      blockers.push({
        code: 'INSIGHT_REQUIRES_SOURCED_FACT',
        severity: 'blocker',
        message:
          'Perlu sumber: Kartu INSIGHT wajib memiliki minimal 1 fakta bersumber ber-URL sebelum terbit.',
      });
    }

    // Factual source URL quality & new-publish fact-check confirmation
    const sourceAudit = auditCardFactualSources({
      title: input.title,
      narrative: narrativeText,
      context: input.context,
      coverImageUrl: input.coverImageUrl,
      research: input.research,
      slides,
    });
    if (sourceAudit.placeholderUrls.length > 0) {
      blockers.push({
        code: 'BLOCK_PLACEHOLDER_SOURCE_URL',
        severity: 'blocker',
        message:
          'DIBLOKIR: Tautan sumber mengandung URL placeholder. Gunakan tautan halaman artikel/riset yang asli.',
      });
    }
    const specificNonHomepageUrls = [
      ...(input.research?.fakta || []).map((f) => f.url),
      ...slides.flatMap((s) => (s.sources || []).map((ref) => ref.url)),
    ].filter((u) => Boolean(sanitizeSafeHttpUrl(u)) && !isPlaceholderUrl(u) && !isHomepageOnlyUrl(u));

    if (sourceAudit.homepageUrls.length > 0) {
      if (input.isNewPublish && containsStatClaim && specificNonHomepageUrls.length === 0) {
        blockers.push({
          code: 'BLOCK_HOMEPAGE_ONLY_SOURCE',
          severity: 'blocker',
          message:
            'Perlu tautan spesifik: Sumber klaim faktual pada kartu baru tidak boleh hanya beranda domain. Tempel URL halaman artikel/riset yang sesuai.',
        });
      } else {
        warnings.push({
          code: 'WARN_HOMEPAGE_ONLY_SOURCE',
          severity: 'warning',
          message:
            'Tautan sumber hanya mengarah ke beranda domain, bukan halaman artikel/riset spesifik. Perbarui agar pembaca bisa langsung memeriksa sumbernya.',
        });
      }
    }

    if (input.isNewPublish && containsStatClaim && !input.factCheckApproved) {
      blockers.push({
        code: 'BLOCK_FACT_CHECK_APPROVAL_REQUIRED',
        severity: 'blocker',
        message:
          'Perlu verifikasi fakta: Centang konfirmasi bahwa angka/klaim faktual dan tautan sumber sudah diperiksa sebelum menerbitkan kartu baru.',
      });
    }
  } else {
    if (containsStatClaim && totalClickableSources === 0) {
      warnings.push({
        code: 'NEEDS_SOURCE',
        severity: 'warning',
        message:
          'Perlu sumber: Teks memuat angka/statistik tanpa sumber ber-URL. Lengkapi nama, tahun, & URL sebelum diterbitkan.',
      });
    }
    const draftAudit = auditCardFactualSources({
      title: input.title,
      narrative: narrativeText,
      context: input.context,
      coverImageUrl: input.coverImageUrl,
      research: input.research,
      slides,
    });
    if (draftAudit.homepageUrls.length > 0) {
      warnings.push({
        code: 'WARN_HOMEPAGE_ONLY_SOURCE',
        severity: 'warning',
        message:
          'Tautan sumber masih berupa beranda domain. Gunakan tautan halaman artikel/riset spesifik.',
      });
    }
    if (draftAudit.placeholderUrls.length > 0) {
      warnings.push({
        code: 'WARN_PLACEHOLDER_SOURCE_URL',
        severity: 'warning',
        message: 'Tautan sumber mengandung URL placeholder.',
      });
    }
  }

  // Item 2: Strict 4:3 fit at 360px (max 170 chars, max 3 points, zero clipping/scroll) — BLOCKER for publish/schedule!
  for (let i = 0; i < slides.length; i += 1) {
    const sl = slides[i];
    if (sl.type === 'cover') continue;
    const fit = checkSlideFits4x3At360px(sl);
    if (!fit.fits) {
      const detail =
        fit.pointCount > MAX_SLIDE_POINTS
          ? `Slide ${i + 1} (${sl.label}) punya ${fit.pointCount} poin (maks. ${MAX_SLIDE_POINTS} poin agar muat di kotak 4:3).`
          : fit.charCount > MAX_SLIDE_CHARS
            ? `Slide ${i + 1} (${sl.label}) panjangnya ${fit.charCount}/${MAX_SLIDE_CHARS} karakter dan tidak muat di rasio 4:3 pada layar 360px. Ringkas dulu sebelum terbit.`
            : `Slide ${i + 1} (${sl.label}) terlalu tinggi untuk rasio 4:3 pada layar 360px (${fit.charCount}/${MAX_SLIDE_CHARS} karakter). Ringkas teks agar sumber tetap terlihat tanpa terpotong.`;
      if (isPublishing) {
        blockers.push({
          code: fit.pointCount > MAX_SLIDE_POINTS ? `BLOCK_SLIDE_POINTS_${i + 1}` : `BLOCK_SLIDE_OVERFLOW_4X3_${i + 1}`,
          severity: 'blocker',
          message: `DIBLOKIR: ${detail}`,
        });
      } else {
        warnings.push({
          code: `SLIDE_TOO_LONG_${i + 1}`,
          severity: 'warning',
          message: detail,
        });
      }
    }
  }

  // 5. Length & style warnings
  const titleWords = input.title.trim().split(/\s+/).filter(Boolean).length;
  if (titleWords > 8) {
    warnings.push({
      code: 'TITLE_TOO_LONG',
      severity: 'warning',
      message: `Judul saat ini ${titleWords} kata (maks. 8 kata agar tidak terpotong di cover).`,
    });
  }

  const narrativeWords = narrativeText.split(/\s+/).filter(Boolean).length;
  if (narrativeWords > 45) {
    warnings.push({
      code: 'NARRATIVE_TOO_LONG',
      severity: 'warning',
      message: `Narasi singkat di kartu ${narrativeWords} kata (disarankan 2–3 kalimat, maks. 45 kata).`,
    });
  }

  const questionWords = input.question.trim().split(/\s+/).filter(Boolean).length;
  if (questionWords > 15) {
    warnings.push({
      code: 'QUESTION_TOO_LONG',
      severity: 'warning',
      message: `Pertanyaan ${questionWords} kata (disarankan maks. 15 kata).`,
    });
  }

  for (const opt of nonEmptyOptions) {
    if (opt.label.trim().length > 40) {
      warnings.push({
        code: `OPTION_LONG_${opt.id}`,
        severity: 'warning',
        message: `Opsi ${opt.id} melebihi 40 karakter (${opt.label.trim().length} karakter).`,
      });
    }
  }

  const normalizedOpts = nonEmptyOptions.map((o) =>
    o.label
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .trim()
  );
  if (new Set(normalizedOpts).size < normalizedOpts.length) {
    warnings.push({
      code: 'OPTIONS_OVERLAP',
      severity: 'warning',
      message: 'Ada opsi yang identik atau tumpang tindih. Pastikan tiap opsi tegas berbeda.',
    });
  }
  if (nonEmptyOptions.length >= 2) {
    const lengths = nonEmptyOptions.map((o) => o.label.trim().length);
    const maxLen = Math.max(...lengths);
    const minLen = Math.min(...lengths);
    if (minLen > 0 && maxLen / minLen >= 3) {
      warnings.push({
        code: 'OPTIONS_UNBALANCED_LENGTH',
        severity: 'warning',
        message: 'Panjang opsi tidak seimbang (ada yang jauh lebih panjang dari opsi lain).',
      });
    }
  }

  // 6. Public figure / ordinary person / minor
  for (const re of PUBLIC_FIGURE_OR_MINOR_PATTERNS) {
    if (re.test(fullText)) {
      warnings.push({
        code: 'MENTIONS_FIGURE_OR_MINOR',
        severity: 'warning',
        message: 'Konteks menyebut nama tokoh publik atau anak di bawah umur. Pertimbangkan anonimisasi/generalisasi.',
      });
      break;
    }
  }
  if (/\b(pak|bu|mas|mbak|saudara|sdr\.?)\s+[A-Z][a-z]{2,}\b/.test(narrativeText)) {
    warnings.push({
      code: 'MENTIONS_ORDINARY_PERSON',
      severity: 'warning',
      message: 'Konteks terdeteksi menyebut nama orang biasa. Hindari menyebut identitas individu.',
    });
  }

  // 7. Leading question
  if (LEADING_QUESTION_PATTERNS.some((re) => re.test(input.question))) {
    warnings.push({
      code: 'LEADING_QUESTION',
      severity: 'warning',
      message: 'Pertanyaan terindikasi menggiring opini ("Bukankah...", "Setujukah kamu bahwa X buruk..."). Ubah jadi netral.',
    });
  }

  // 8. Numbers/facts without source
  const validFacts = (input.research?.fakta || []).filter(
    (f) => Boolean(f.teks?.trim() && f.sumber?.trim())
  );
  const hasAnySlideSource = slides.some((s) => Boolean(s.source?.trim()));
  if (
    /\b(\d+([.,]\d+)?\s?(%|persen|juta|miliar|triliun|ribu|orang|kali)|survei|riset|studi|data bps|ojk|bi)\b/i.test(
      narrativeText
    ) &&
    validFacts.length === 0 &&
    !input.sourceLabel?.trim() &&
    !hasAnySlideSource
  ) {
    warnings.push({
      code: 'MISSING_SOURCE_FOR_FACTS',
      severity: 'warning',
      message: 'Narasi menyebut angka/fakta, tetapi belum ada sumber riset. Jangan tampilkan angka tanpa sumber kredibel.',
    });
  }

  // 9. INSIGHT card checks
  if (jenisKartu === 'INSIGHT') {
    if (
      VALUE_ATTITUDE_TOPICS.test(`${input.title} ${narrativeText} ${input.question}`) &&
      (!input.pertanyaanPerilakuTerkait || !input.pertanyaanPerilakuTerkait.question.trim())
    ) {
      warnings.push({
        code: 'IDEAL_ANSWER_BIAS',
        severity: 'warning',
        message:
          'Rawan bias jawaban ideal: kartu INSIGHT tentang nilai/sikap sebaiknya dipasangkan dengan pertanyaan perilaku terkait.',
      });
    }
  }

  // 10. Sponsor neutral check
  if (input.sponsorName?.trim() && LEADING_QUESTION_PATTERNS.some((re) => re.test(fullText))) {
    warnings.push({
      code: 'SPONSOR_LEADING_CHECK',
      severity: 'warning',
      message: 'Kartu sponsor wajib netral, sponsor tidak boleh mengubah opsi menjadi menggiring.',
    });
  }

  // 11. Carousel slide balance & neutrality checks
  if (sideSlides.length >= 2) {
    const pointCounts = sideSlides.map((s) => (s.points || []).filter(Boolean).length);
    if (Math.max(...pointCounts) - Math.min(...pointCounts) >= 2) {
      warnings.push({
        code: 'SLIDE_POINTS_UNBALANCED',
        severity: 'warning',
        message: 'Jumlah poin antar kubu di carousel tidak seimbang. Samakan jumlah poin tiap kubu.',
      });
    }
    const charCounts = sideSlides.map((s) => (s.points || []).join(' ').length);
    const minC = Math.min(...charCounts);
    const maxC = Math.max(...charCounts);
    if (minC > 0 && maxC / minC >= 2.2) {
      warnings.push({
        code: 'SLIDE_LENGTH_UNBALANCED',
        severity: 'warning',
        message: 'Panjang teks antar kubu di carousel cukup timpang. Seimbangkan panjang tiap kubu.',
      });
    }
  }

  for (const slide of slides) {
    const slideText = `${slide.heading || ''} ${slide.campName || ''} ${slide.body || ''} ${(slide.points || []).join(' ')}`;
    if (JUDGMENTAL_SLIDE_WORDS.test(slideText)) {
      warnings.push({
        code: `SLIDE_JUDGMENTAL_${slide.type}`,
        severity: 'warning',
        message: `Slide "${slide.label}" mengandung kata menghakimi atau menyimpulkan. Jaga nada netral dan seimbang.`,
      });
      break;
    }
  }

  return {
    validToPublish: blockers.length === 0,
    blockers,
    warnings,
  };
}

// ================= BULK TEXT IMPORT PARSER (BAGIAN 3b — ZERO TEMPLATES!) =================

export interface ParsedBulkDebateCard {
  tempId: string;
  category: string;
  title: string;
  context: string;
  question: string;
  options: DebatePollOption[];
  isScale: boolean;
  tujuanInsight: string;
  jenisKartu: DebateCardKind;
  kategoriIndustri: IndustryCategory;
  sourceLabel: string | null;
  slides: DebateCarouselSlide[];
  validation: DebateValidationResult;
}

export function parseBulkDebateText(
  rawText: string,
  categories: string[] = DEFAULT_DEBATE_CATEGORIES
): ParsedBulkDebateCard[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim());

  const results: ParsedBulkDebateCard[] = [];
  let currentCategory = categories[0] || 'Makanan & Kebiasaan';

  let currentTitle = '';
  let bodyLines: string[] = [];
  let options: DebatePollOption[] = [];
  let tujuanInsight = '';
  let sourceLabel: string | null = null;

  const flushCard = () => {
    if (!currentTitle && options.length === 0) return;

    let question = '';
    const contextParts: string[] = [];

    const nonEmptyBody = bodyLines.filter(Boolean);
    const qIdx = [...nonEmptyBody].reverse().findIndex((l) => l.endsWith('?'));
    if (qIdx !== -1) {
      const actualIdx = nonEmptyBody.length - 1 - qIdx;
      question = nonEmptyBody[actualIdx];
      nonEmptyBody.forEach((l, i) => {
        if (i !== actualIdx) contextParts.push(l);
      });
    } else if (nonEmptyBody.length >= 2) {
      question = nonEmptyBody[nonEmptyBody.length - 1];
      contextParts.push(...nonEmptyBody.slice(0, -1));
    } else if (nonEmptyBody.length === 1) {
      question = nonEmptyBody[0];
    }

    const cleanTitle = stripEmojisFromText(currentTitle)
      .replace(/^[-–—•*]\s*/, '')
      .trim();
    const cleanContext = contextParts.join(' ').trim();
    const cleanQuestion = question.trim();
    const jenisKartu: DebateCardKind = tujuanInsight.trim() ? 'INSIGHT' : 'RINGAN';
    const finalOptions = options.slice(0, 4);
    const isScale = detectIsScaleOptions(finalOptions);
    const kategoriIndustri = inferIndustryCategory(
      `${currentCategory} ${cleanTitle} ${cleanContext} ${tujuanInsight}`
    );

    // ZERO template slides on parse! Slides MUST be generated via real AI Research or written manually.
    const validation = validateDebateCard({
      jenisKartu,
      title: cleanTitle,
      context: cleanContext,
      narrative: cleanContext,
      question: cleanQuestion,
      options: finalOptions,
      sourceLabel,
      tujuanInsight,
      slides: [],
    });

    results.push({
      tempId: `bulk-${results.length + 1}-${Math.random().toString(36).slice(2, 7)}`,
      category: currentCategory,
      title: cleanTitle,
      context: cleanContext,
      question: cleanQuestion,
      options: finalOptions,
      isScale,
      tujuanInsight: tujuanInsight.trim(),
      jenisKartu,
      kategoriIndustri,
      sourceLabel,
      slides: [],
      validation,
    });

    currentTitle = '';
    bodyLines = [];
    options = [];
    tujuanInsight = '';
    sourceLabel = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line) continue;

    const insightMatch = line.match(
      /^(?:→|->|=>|-)?\s*(?:dipakai untuk|tujuan insight|insight)\s*:\s*(.+)$/i
    );
    if (insightMatch) {
      tujuanInsight = insightMatch[1].trim();
      continue;
    }

    const sourceMatch = line.match(/^sumber\s*:\s*(.+)$/i);
    if (sourceMatch) {
      sourceLabel = sourceMatch[1].trim();
      continue;
    }

    const optMatch = line.match(/^([A-D])[.)]\s+(.+)$/i);
    if (optMatch) {
      const optId = optMatch[1].toUpperCase();
      const label = stripEmojisFromText(optMatch[2]).trim().slice(0, 60);
      options.push({ id: optId, label });
      continue;
    }

    const numTitleMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (numTitleMatch) {
      flushCard();
      currentTitle = stripEmojisFromText(numTitleMatch[1]);
      continue;
    }

    const strippedLine = stripEmojisFromText(line).replace(/^#+\s*/, '').trim();
    const startsWithEmoji = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(line);
    const isKnownCategory = categories.some(
      (c) => c.toLowerCase() === strippedLine.toLowerCase()
    );
    const looksLikeCategoryHeader =
      (startsWithEmoji || /^##+\s+/.test(line) || isKnownCategory || /^kategori\s*:/i.test(line)) &&
      strippedLine.length > 2 &&
      strippedLine.length <= 45 &&
      !line.endsWith('?') &&
      !line.endsWith('.');

    if (looksLikeCategoryHeader) {
      flushCard();
      currentCategory = normalizeDebateCategory(strippedLine, categories);
      continue;
    }

    if (currentTitle) {
      bodyLines.push(line);
    } else {
      currentTitle = stripEmojisFromText(line);
    }
  }

  flushCard();
  return results;
}
