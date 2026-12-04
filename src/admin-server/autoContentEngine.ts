import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  appendAuditLog,
  getAdminKvSetting,
  getBudgetSettings,
  listAdminArticles,
  saveAdminArticle,
  saveAdminKvSetting,
} from './db.ts';
import {
  classifyGeminiError,
  runProgrammaticFactCheck,
} from './aiPipeline.ts';
import { getActiveReaderInterestWeights7d } from './readerStore.ts';
import { setAdminFeaturedPoll } from './pollStore.ts';
import { ensureStatsEntry } from './queue.ts';
import {
  buildArticleCarouselSlides,
  clampWords,
  SLIDE_BANK,
  type SlideBankTypeCode,
} from '../lib/carouselSlides.ts';
import {
  CATEGORY_CLASSIFICATION_RULES,
  EDITORIAL_CATEGORIES,
  isValidEditorialCategory,
  mapEditorialCategoryToCoreCategory,
  normalizeOfficialMediaName,
  resolveEditorialCategory,
  sanitizeExternalHttpUrl,
  stripHtmlAndRawUrls,
  type EditorialCategory,
} from '../lib/categoryIllustrations.ts';
import { D3_AGE_SEGMENTS, D3_PROFESSIONS } from '../lib/pointsSystem.ts';
import type {
  AdminArticlePoll,
  AdminArticleRecord,
  ArticleCoverConfig,
  ArticleCoverType,
  ArticleResearchSummary,
  AutoContentEngineConfig,
  AutoContentEngineOverviewResponse,
  AutoContentEngineRunLog,
  AutoContentMonthlyCostSummary,
  AutoContentRunItemSummary,
  AutoFactCheckItem,
  DiscardedCandidateLog,
  EducationTopicRecord,
  PollCandidateWithScore,
  PollOfTheDayRecord,
  PollTypeCode,
} from './types.ts';

// ================= CONSTANTS & KV KEYS =================

const KV_CONFIG_KEY = 'auto_content_engine_config';
const KV_RUNS_KEY = 'auto_content_engine_runs';
const KV_EDU_TOPICS_KEY = 'auto_content_edu_topics';
const KV_SEGMENT_HISTORY_KEY = 'auto_content_segment_history';
const KV_POLL_OF_DAY_KEY = 'poll_of_the_day_v1';

export const ENGINE_RESEARCH_MODEL = 'gemini-4-hydrogen'; // Grounded Google Search ONLY in Step 1
export const ENGINE_WRITER_MODEL = 'gemini-3.1-flash-lite'; // Ungrounded Flash Lite for Poll Gate & Writer
export const ENGINE_IMAGE_MODEL = 'gemini-3.1-flash-lite-image'; // Custom editorial cover illustrations

const MODEL_PRICING_PER_1M: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0.15, output: 0.6 },
  'gemini-3.1-flash-lite': { input: 0.075, output: 0.3 },
};
// Google Search grounding pricing ($35 per 1,000 grounded requests) & image generation estimate
const GROUNDING_REQUEST_USD = 0.035;
const IMAGE_GENERATION_USD = 0.039;

const EDU_TOPIC_COOLDOWN_MS = 60 * 24 * 60 * 60 * 1000; // 60 days
const WEEKLY_TOPIC_GEN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEDUP_WINDOW_MS = 72 * 60 * 60 * 1000; // 72 hours (Bagian 3)
const MAX_NEWS_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours (Bagian 3)
const MIN_POLL_QUALITY_SCORE = 4.0;
const HEALTH_FINANCE_DISCLAIMER = 'Konsultasikan dengan ahlinya untuk kondisimu.';

const COVERS_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'covers');

/** Bagian 1: Hard-blocked topics that MUST NEVER enter the pipeline */
const HARD_BLOCKED_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'SARA / konflik identitas', regex: /\b(sara|penistaan agama|aliran sesat|kafir|murtad|konflik agama|etnis tertentu)\b/i },
  { label: 'Agama sensitif', regex: /\b(fatwa haram|debat teologi|pindah agama|perang agama)\b/i },
  { label: 'LGBT', regex: /\b(lgbt|lgbtq|homoseksual|transgender|pernikahan sesama jenis)\b/i },
  { label: 'Pilihan partai / calon / tokoh politik', regex: /\b(pilih capres|dukung capres|elektabilitas capres|pilihan partai|coblos siapa|survei elektabilitas|dukung paslon|setuju dengan (presiden|menteri|gubernur|bupati|tokoh))\b/i },
  { label: 'Judi online / pornografi', regex: /\b(situs judi|slot gacor|pornografi|video syur)\b/i },
];

/** Topics that require mandatory human review before publishing (Bagian 3 Langkah 5) */
const SENSITIVE_REVIEW_KEYWORDS = [
  'bencana',
  'gempa',
  'tsunami',
  'banjir bandang',
  'longsor',
  'erupsi',
  'kebakaran hebat',
  'kriminal',
  'pembunuhan',
  'penculikan',
  'pemerkosaan',
  'narkoba',
  'terorisme',
  'korupsi',
  'tersangka',
  'terdakwa',
  'tewas',
  'korban jiwa',
  'meninggal dunia',
  'bunuh diri',
  'kecelakaan maut',
  'kerusuhan',
  'demo ricuh',
  'overdosis',
  'obat keras',
  'dosis obat',
  'aborsi',
  'ruu',
  'dpr',
  'undang-undang',
  'menteri',
  'presiden',
];

/** Bagian 3: Banned generic survey poll phrasing */
const BANNED_POLL_PATTERNS = [
  /bagaimana pendapatmu/i,
  /seberapa relevan/i,
  /apakah info ini membantu/i,
  /apakah berita ini penting/i,
  /bagaimana tanggapanmu/i,
  /menurutmu bagaimana/i,
  /seberapa penting kabar ini/i,
];

/** Bagian 0: Banned legacy filler templates */
const TEMPLATE_FILLER_PATTERNS = [
  /kabar ini masuk dalam sorotan kategori/i,
  /untuk konteks lengkap/i,
  /simak detail lengkapnya/i,
  /poin ringkasan utama sedang disiapkan/i,
  /disarikan dari/i,
  /buka post/i,
  /perubahan ini berdampak langsung pada pembaca harian/i,
];

const REJECTED_INTERMEDIATE_HOSTS = [
  'news.google.com',
  'vertexaisearch.cloud.google.com',
  'google.com',
  'www.google.com',
  't.co',
  'bit.ly',
  'tinyurl.com',
];

interface SegmentHistoryEntry {
  timestamp: string;
  age: string;
  profession: string;
  category: string;
}

interface ResearchedNewsCandidate {
  candidateId: string;
  kind: 'berita';
  category: EditorialCategory;
  judul_faktual: string;
  poin_fakta: string[];
  angka_penting: string[];
  nama_penting: string[];
  tanggal_kejadian: string;
  dilema_sehari_hari: string;
  sumber: Array<{ name: string; url: string }>;
}

interface PlannedEduCandidate {
  candidateId: string;
  kind: 'edukasi';
  category: EditorialCategory;
  topic: EducationTopicRecord;
  targetAge: string;
  targetProfession: string;
}

interface ScoredTopicCandidate {
  candidateId: string;
  kind: 'berita' | 'edukasi';
  category: EditorialCategory;
  newsData?: ResearchedNewsCandidate;
  eduData?: PlannedEduCandidate;
  targetAge: string;
  targetProfession: string;
  pollCandidates: PollCandidateWithScore[];
  bestPoll: PollCandidateWithScore;
}

const DEFAULT_CONFIG: AutoContentEngineConfig = {
  paused: false,
  daytimeStartWib: 7, // 07.00 WIB
  daytimeEndWib: 21, // 21.00 WIB
  totalPerHour: 2, // 2 konten/run -> ~30/hari
  newsRatioPct: 60, // ~60% berita, ~40% edukasi
  daytimeNewsCount: 1,
  daytimeEduCount: 1,
  nightEduCount: 0,
  pollOfDayHourWib: 6, // 06.00 WIB
  monthlyBudgetWarnIdr: 1_500_000,
  researchModel: ENGINE_RESEARCH_MODEL,
  writerModel: ENGINE_WRITER_MODEL,
  imageModel: ENGINE_IMAGE_MODEL,
  lastWeeklyTopicGenAt: null,
  updatedAt: new Date().toISOString(),
};

let isEngineRunning = false;
let schedulerTimer: NodeJS.Timeout | null = null;
let lastScheduledWibHourKey = '';
let lastPollOfDayWibDateKey = '';

// ================= TIME & GEMINI HELPERS =================

export function getWibDateParts(date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  monthKey: string;
  dateKey: string;
  hourKey: string;
  label: string;
  daysInMonth: number;
  elapsedDaysFraction: number;
} {
  const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
  const wib = new Date(wibMs);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() + 1;
  const day = wib.getUTCDate();
  const hour = wib.getUTCHours();
  const minute = wib.getUTCMinutes();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const elapsedDaysFraction = Math.max(1 / 24, day - 1 + (hour + minute / 60) / 24);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateKey = `${year}-${pad(month)}-${pad(day)}`;
  return {
    year,
    month,
    day,
    hour,
    minute,
    monthKey: `${year}-${pad(month)}`,
    dateKey,
    hourKey: `${dateKey}-${pad(hour)}`,
    label: `${pad(day)}/${pad(month)} ${pad(hour)}:${pad(minute)} WIB`,
    daysInMonth,
    elapsedDaysFraction,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum terkonfigurasi di server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function estimateCallUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  groundedRequests = 0,
  imagesGenerated = 0
): number {
  const p = MODEL_PRICING_PER_1M[model] ?? MODEL_PRICING_PER_1M[ENGINE_WRITER_MODEL];
  const tokenUsd =
    (inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output;
  return Number(
    (
      tokenUsd +
      groundedRequests * GROUNDING_REQUEST_USD +
      imagesGenerated * IMAGE_GENERATION_USD
    ).toFixed(6)
  );
}

// ================= SSRF-SAFE PUBLIC URL HTTP 200 & REAL MEDIA RESOLVER =================

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.') ||
      lower.startsWith('::ffff:169.254.')
    );
  }
  return true;
}

export function isIntermediateAggregatorHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return REJECTED_INTERMEDIATE_HOSTS.some(
      (bad) => host === bad || host.endsWith(`.${bad}`)
    );
  } catch {
    return true;
  }
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL | null> {
  const sanitized = sanitizeExternalHttpUrl(rawUrl);
  if (!sanitized) return null;
  let parsed: URL;
  try {
    parsed = new URL(sanitized);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    return null;
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) return null;
    return parsed;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) return null;
    for (const rec of records) {
      if (isPrivateOrBlockedIp(rec.address)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * SSRF-safe HTTP 200 verification with manual redirect resolution (up to 6 hops).
 * Resolves vertexaisearch / news.google.com redirect links to final media URL and
 * rejects any final URL that still sits on an aggregator/intermediate host.
 */
export async function verifyPublicHttp200Url(
  rawUrl: string,
  timeoutMs = 7000
): Promise<{ ok: boolean; status: number; finalUrl: string; error?: string }> {
  let currentUrl = rawUrl.trim();
  const visited = new Set<string>();

  for (let hop = 0; hop < 6; hop += 1) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    if (!safeUrl) {
      return {
        ok: false,
        status: 0,
        finalUrl: currentUrl,
        error: 'URL tidak aman atau host diblokir.',
      };
    }
    const href = safeUrl.toString();
    if (visited.has(href)) {
      return { ok: false, status: 0, finalUrl: href, error: 'Redirect loop terdeteksi.' };
    }
    visited.add(href);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      let res = await fetch(href, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; KuriozFactVerifier/2.0; +https://kurioz.id)',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });

      if (res.status === 405 || res.status === 403 || res.status === 400 || res.status === 501) {
        res = await fetch(href, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (compatible; KuriozFactVerifier/2.0; +https://kurioz.id)',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
            Range: 'bytes=0-2048',
          },
        });
      }
      clearTimeout(timer);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          return { ok: false, status: res.status, finalUrl: href, error: 'Redirect tanpa lokasi.' };
        }
        currentUrl = new URL(location, href).toString();
        continue;
      }

      const is200 = res.status === 200 || res.status === 206;
      if (!is200) {
        return {
          ok: false,
          status: res.status,
          finalUrl: href,
          error: `HTTP ${res.status}`,
        };
      }

      if (isIntermediateAggregatorHost(href)) {
        return {
          ok: false,
          status: 200,
          finalUrl: href,
          error: 'URL masih berupa link perantara (news.google.com / redirect), bukan media asli.',
        };
      }

      return {
        ok: true,
        status: 200,
        finalUrl: href,
      };
    } catch (err) {
      clearTimeout(timer);
      return {
        ok: false,
        status: 0,
        finalUrl: href,
        error: err instanceof Error ? err.message : 'Gagal menghubungi URL sumber.',
      };
    }
  }

  return { ok: false, status: 0, finalUrl: currentUrl, error: 'Terlalu banyak redirect.' };
}

// ================= BANK TOPIK EDUKASI (13 KATEGORI + DILEMA & MITOS_FAKTA) =================

function createSeedEducationTopics(): EducationTopicRecord[] {
  const now = new Date().toISOString();
  const seeds: Array<{
    category: EditorialCategory;
    ages: string[];
    professions: string[];
    title: string;
    angleHint: string;
    preferredPollType: PollTypeCode;
  }> = [
    {
      category: 'Ekonomi & Keuangan',
      ages: ['18–24', '25–34'],
      professions: ['Karyawan swasta', 'Freelancer/Kreator'],
      title: 'Paylater 0% beneran gratis atau ada biaya tersembunyi?',
      angleHint: 'Bahas biaya admin, denda telat bayar, dan kebiasaan cicilan bulanan secara objektif.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Ekonomi & Keuangan',
      ages: ['25–34', '35–44'],
      professions: ['Karyawan swasta', 'Ibu/Bapak rumah tangga'],
      title: 'Dana darurat lebih baik taruh di tabungan biasa atau deposito?',
      angleHint: 'Bandingkan likuiditas pencairan cepat vs bunga dan penalti tarik sebelum jatuh tempo.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Ekonomi & Keuangan',
      ages: ['25–34', '35–44', '45+'],
      professions: ['Wirausaha/UMKM', 'Ibu/Bapak rumah tangga'],
      title: 'Bedanya bunga flat dan bunga efektif saat cicil kendaraan atau KPR',
      angleHint: 'Kenapa cicilan bunga flat kelihatan kecil di awal tapi total bunganya bisa lebih besar.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Kerja & Karier',
      ages: ['18–24', '25–34'],
      professions: ['Karyawan swasta', 'Mahasiswa'],
      title: 'Kerja WFH gaji pas-pasan atau WFO tiap hari gaji lebih gede?',
      angleHint: 'Hitung ongkos transport, waktu komuter, makan siang, dan peluang networking di kantor.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Kerja & Karier',
      ages: ['18–24', '25–34'],
      professions: ['Karyawan swasta', 'Freelancer/Kreator'],
      title: 'Chat kerja masuk jam 9 malam, wajib dibalas atau tunggu besok?',
      angleHint: 'Bahas batasan jam kerja, ekspektasi atasan, dan cara menjaga komunikasi tetap profesional.',
      preferredPollType: 'PENGALAMAN',
    },
    {
      category: 'Kerja & Karier',
      ages: ['25–34', '35–44'],
      professions: ['Karyawan swasta', 'PNS/BUMN'],
      title: 'Karyawan kontrak PKWT beneran berhak dapat uang kompensasi saat habis kontrak?',
      angleHint: 'Penjelasan umum tentang hak uang kompensasi PKWT sesuai aturan ketenagakerjaan Indonesia.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Teknologi',
      ages: ['18–24', '25–34', '35–44'],
      professions: ['Karyawan swasta', 'Mahasiswa', 'Pelajar'],
      title: 'Cas HP semalaman beneran bikin baterai cepat rusak?',
      angleHint: 'Cara kerja chip pengatur arus di HP modern vs pengaruh suhu panas saat dicas.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Teknologi',
      ages: ['25–34', '35–44', '45+'],
      professions: ['Ibu/Bapak rumah tangga', 'Wirausaha/UMKM', 'PNS/BUMN'],
      title: 'Tutup semua aplikasi di latar belakang beneran bikin baterai lebih hemat?',
      angleHint: 'Fakta teknis manajemen RAM Android/iOS yang justru boros daya saat app dibuka ulang dari nol.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Teknologi',
      ages: ['18–24', '25–34'],
      professions: ['Freelancer/Kreator', 'Karyawan swasta'],
      title: 'Pakai Wi-Fi gratis kafe tanpa VPN, aman buat buka mobile banking?',
      angleHint: 'Risiko jaringan publik, pentingnya HTTPS dan autentikasi dua faktor.',
      preferredPollType: 'PENGALAMAN',
    },
    {
      category: 'Kesehatan',
      ages: ['18–24', '25–34'],
      professions: ['Karyawan swasta', 'Mahasiswa'],
      title: 'Minum kopi pagi sebelum sarapan beneran bikin asam lambung langsung naik?',
      angleHint: 'Respons tubuh tiap orang terhadap kafein saat perut kosong secara umum dan netral.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Kesehatan',
      ages: ['25–34', '35–44', '45+'],
      professions: ['Ibu/Bapak rumah tangga', 'Karyawan swasta'],
      title: 'Mandi malam beneran jadi penyebab utama rematik?',
      angleHint: 'Meluruskan mitos populer di Indonesia tentang mandi malam vs penyebab medis rematik secara umum.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Kesehatan',
      ages: ['18–24', '25–34'],
      professions: ['Pelajar', 'Mahasiswa', 'Karyawan swasta'],
      title: 'Tidur 12 jam di akhir pekan bisa melunasi utang begadang seminggu?',
      angleHint: 'Penjelasan ritme sirkadian dan pola tidur teratur secara umum.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Pendidikan',
      ages: ['18–24', '25–34'],
      professions: ['Pelajar', 'Mahasiswa'],
      title: 'Belajar pakai AI buat ngerjain tugas: bantu paham atau bikin malas mikir?',
      angleHint: 'Cara memanfaatkan AI sebagai tutor tanya-jawab tanpa copy-paste mentah.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Pendidikan',
      ages: ['18–24', '25–34', '35–44'],
      professions: ['Mahasiswa', 'Karyawan swasta'],
      title: 'Gelar S2 di Indonesia: masih mendongkrak gaji atau kalah sama sertifikasi skill?',
      angleHint: 'Bandingkan biaya, waktu kuliah, dan kebutuhan industri untuk S2 vs kursus keahlian.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Gaya Hidup',
      ages: ['18–24', '25–34'],
      professions: ['Mahasiswa', 'Karyawan swasta'],
      title: 'Masak sendiri tiap hari beneran lebih hemat dibanding beli warteg?',
      angleHint: 'Hitung belanja bahan, gas, waktu masak, dan porsi makan untuk 1 orang vs keluarga.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Gaya Hidup',
      ages: ['25–34', '35–44', '45+'],
      professions: ['Ibu/Bapak rumah tangga', 'PNS/BUMN'],
      title: 'Matikan AC lalu nyalakan lagi lebih hemat dibanding biarkan menyala stabil?',
      angleHint: 'Cara kerja kompresor AC inverter vs non-inverter terhadap tagihan listrik rumah.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Sains & Lingkungan',
      ages: ['18–24', '25–34', '35–44'],
      professions: ['Pelajar', 'Mahasiswa', 'Ibu/Bapak rumah tangga'],
      title: 'Air hujan di kota besar beneran aman buat langsung diminum kalau direbus?',
      angleHint: 'Kandungan partikel polusi udara dan debu atap yang tidak hilang hanya dengan direbus.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Sains & Lingkungan',
      ages: ['25–34', '35–44'],
      professions: ['Karyawan swasta', 'Wirausaha/UMKM'],
      title: 'Kantong plastik "ramah lingkungan" beneran hancur dalam hitungan minggu?',
      angleHint: 'Beda plastik bio-degradable, oxo-degradable, dan kompos di tempat pembuangan sampah.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Olahraga',
      ages: ['18–24', '25–34', '35–44'],
      professions: ['Karyawan swasta', 'Mahasiswa'],
      title: 'Lari pakai jaket tebal biar banyak keringat, beneran lebih cepat bakar lemak?',
      angleHint: 'Beda kehilangan cairan tubuh (keringat) vs pembakaran kalori sebenarnya.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Olahraga',
      ages: ['18–24', '25–34'],
      professions: ['Pelajar', 'Karyawan swasta'],
      title: 'Olahraga pagi sebelum kerja atau malam setelah pulang kantor?',
      angleHint: 'Kelebihan energi pagi vs fleksibilitas waktu malam untuk konsistensi rutin.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Hiburan',
      ages: ['18–24', '25–34'],
      professions: ['Mahasiswa', 'Freelancer/Kreator', 'Karyawan swasta'],
      title: 'Nonton bioskop hari kerja atau tunggu masuk platform streaming di rumah?',
      angleHint: 'Perbandingan harga tiket + camilan vs pengalaman layar besar dan spoiler medsos.',
      preferredPollType: 'PILIH_AB',
    },
    {
      category: 'Nasional',
      ages: ['25–34', '35–44', '45+'],
      professions: ['Karyawan swasta', 'Ibu/Bapak rumah tangga', 'PNS/BUMN'],
      title: 'KTP digital di HP beneran sudah bisa menggantikan e-KTP fisik di semua urusan?',
      angleHint: 'Fungsi Identitas Kependudukan Digital (IKD) dan layanan yang masih meminta fisik.',
      preferredPollType: 'MITOS_FAKTA',
    },
    {
      category: 'Internasional',
      ages: ['18–24', '25–34'],
      professions: ['Mahasiswa', 'Karyawan swasta'],
      title: 'Harga dolar AS naik, kenapa harga tahu tempe di pasar ikut terasa mahal?',
      angleHint: 'Rantai impor kedelai dan biaya logistik global yang nyambung ke dapur harian.',
      preferredPollType: 'PENGALAMAN',
    },
  ];

  return seeds.map((s, idx) => ({
    id: `edu-seed-v2-${idx + 1}`,
    category: s.category,
    targetAgeRanges: s.ages,
    targetProfessions: s.professions,
    title: s.title,
    angleHint: s.angleHint,
    preferredPollType: s.preferredPollType,
    needsLiveFacts: false,
    createdAt: now,
    createdBy: 'seed',
    lastUsedAt: null,
  }));
}

// ================= CONFIG & EDUCATION TOPICS CRUD =================

export async function getAutoContentEngineConfig(): Promise<AutoContentEngineConfig> {
  const stored = await getAdminKvSetting<Partial<AutoContentEngineConfig> | null>(
    KV_CONFIG_KEY,
    null
  );
  if (!stored) return { ...DEFAULT_CONFIG };
  // Migrate old D2 defaults (10/hr, 6-23) cleanly if newsRatioPct was never configured
  const isLegacyV1 = stored.newsRatioPct === undefined && stored.totalPerHour === 10;
  if (isLegacyV1) {
    const migrated: AutoContentEngineConfig = {
      ...DEFAULT_CONFIG,
      paused: Boolean(stored.paused),
      monthlyBudgetWarnIdr: stored.monthlyBudgetWarnIdr ?? DEFAULT_CONFIG.monthlyBudgetWarnIdr,
      lastWeeklyTopicGenAt: stored.lastWeeklyTopicGenAt ?? null,
      updatedAt: new Date().toISOString(),
    };
    await saveAdminKvSetting(KV_CONFIG_KEY, migrated);
    return migrated;
  }

  return {
    ...DEFAULT_CONFIG,
    ...stored,
    researchModel: ENGINE_RESEARCH_MODEL,
    writerModel: ENGINE_WRITER_MODEL,
    imageModel: ENGINE_IMAGE_MODEL,
  };
}

export async function updateAutoContentEngineConfig(
  patch: Partial<AutoContentEngineConfig>
): Promise<AutoContentEngineConfig> {
  const current = await getAutoContentEngineConfig();
  const totalPerHour =
    typeof patch.totalPerHour === 'number' && Number.isFinite(patch.totalPerHour)
      ? Math.max(1, Math.min(10, Math.round(patch.totalPerHour)))
      : current.totalPerHour;
  const newsRatioPct =
    typeof patch.newsRatioPct === 'number' && Number.isFinite(patch.newsRatioPct)
      ? Math.max(0, Math.min(100, Math.round(patch.newsRatioPct)))
      : current.newsRatioPct;
  const daytimeNewsCount = Math.round((totalPerHour * newsRatioPct) / 100);
  const daytimeEduCount = Math.max(0, totalPerHour - daytimeNewsCount);

  const updated: AutoContentEngineConfig = {
    ...current,
    paused: typeof patch.paused === 'boolean' ? patch.paused : current.paused,
    totalPerHour,
    newsRatioPct,
    daytimeStartWib:
      typeof patch.daytimeStartWib === 'number'
        ? Math.max(0, Math.min(23, Math.round(patch.daytimeStartWib)))
        : current.daytimeStartWib,
    daytimeEndWib:
      typeof patch.daytimeEndWib === 'number'
        ? Math.max(0, Math.min(23, Math.round(patch.daytimeEndWib)))
        : current.daytimeEndWib,
    pollOfDayHourWib:
      typeof patch.pollOfDayHourWib === 'number'
        ? Math.max(0, Math.min(23, Math.round(patch.pollOfDayHourWib)))
        : current.pollOfDayHourWib,
    daytimeNewsCount,
    daytimeEduCount,
    nightEduCount:
      typeof patch.nightEduCount === 'number' && Number.isFinite(patch.nightEduCount)
        ? Math.max(0, Math.min(10, Math.round(patch.nightEduCount)))
        : current.nightEduCount,
    monthlyBudgetWarnIdr:
      typeof patch.monthlyBudgetWarnIdr === 'number' && Number.isFinite(patch.monthlyBudgetWarnIdr)
        ? Math.max(100_000, Math.min(50_000_000, Math.round(patch.monthlyBudgetWarnIdr)))
        : current.monthlyBudgetWarnIdr,
    lastWeeklyTopicGenAt:
      patch.lastWeeklyTopicGenAt !== undefined
        ? patch.lastWeeklyTopicGenAt
        : current.lastWeeklyTopicGenAt,
    researchModel: ENGINE_RESEARCH_MODEL,
    writerModel: ENGINE_WRITER_MODEL,
    imageModel: ENGINE_IMAGE_MODEL,
    updatedAt: new Date().toISOString(),
  };

  await saveAdminKvSetting(KV_CONFIG_KEY, updated);
  return updated;
}

export async function listEducationTopics(): Promise<EducationTopicRecord[]> {
  const stored = await getAdminKvSetting<EducationTopicRecord[] | null>(KV_EDU_TOPICS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) {
    // Normalize any legacy categories (e.g. "Sains" -> "Sains & Lingkungan", "Karier & Pendidikan" -> "Kerja & Karier")
    let dirty = false;
    const normalized = stored.map((t) => {
      const resolved = resolveEditorialCategory(t.category);
      if (resolved !== t.category) {
        dirty = true;
        return { ...t, category: resolved };
      }
      return t;
    });
    if (dirty) {
      await saveAdminKvSetting(KV_EDU_TOPICS_KEY, normalized);
    }
    return normalized;
  }
  const seeded = createSeedEducationTopics();
  await saveAdminKvSetting(KV_EDU_TOPICS_KEY, seeded);
  return seeded;
}

export async function saveEducationTopics(topics: EducationTopicRecord[]): Promise<void> {
  await saveAdminKvSetting(KV_EDU_TOPICS_KEY, topics.slice(0, 600));
}

export async function addManualEducationTopic(input: {
  category: string;
  title: string;
  angleHint?: string;
  targetAgeRanges?: string[];
  targetProfessions?: string[];
  needsLiveFacts?: boolean;
  preferredPollType?: PollTypeCode;
}): Promise<EducationTopicRecord> {
  const category = resolveEditorialCategory(input.category);
  const title = stripHtmlAndRawUrls(input.title).slice(0, 140);
  if (!title) {
    throw new Error('Judul topik edukasi wajib diisi.');
  }
  const ages = (input.targetAgeRanges ?? []).filter((a) =>
    (D3_AGE_SEGMENTS as readonly string[]).includes(a)
  );
  const professions = (input.targetProfessions ?? []).filter((p) =>
    (D3_PROFESSIONS as readonly string[]).includes(p)
  );
  const record: EducationTopicRecord = {
    id: `edu-adm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    category,
    targetAgeRanges: ages.length > 0 ? ages : [...D3_AGE_SEGMENTS],
    targetProfessions: professions.length > 0 ? professions : [...D3_PROFESSIONS],
    title,
    angleHint: stripHtmlAndRawUrls(input.angleHint || '').slice(0, 260),
    preferredPollType: input.preferredPollType || 'MITOS_FAKTA',
    needsLiveFacts: Boolean(input.needsLiveFacts),
    createdAt: new Date().toISOString(),
    createdBy: 'admin',
    lastUsedAt: null,
  };
  const existing = await listEducationTopics();
  await saveEducationTopics([record, ...existing]);
  return record;
}

export async function deleteEducationTopic(id: string): Promise<boolean> {
  const existing = await listEducationTopics();
  const next = existing.filter((t) => t.id !== id);
  if (next.length === existing.length) return false;
  await saveEducationTopics(next);
  return true;
}

export async function generateWeeklyEducationTopics(count = 30): Promise<{
  addedCount: number;
  topics: EducationTopicRecord[];
  estimatedUsd: number;
}> {
  const ai = getGeminiClient();
  const existing = await listEducationTopics();
  const existingTitles = new Set(existing.map((t) => normalizeTitleForSimilarity(t.title)));
  const targetCount = Math.max(10, Math.min(50, Math.round(count)));

  const prompt = `Usulkan tepat ${targetCount} topik artikel EDUKASI evergreen yang memicu DILEMA SEHARI-HARI atau MITOS vs FAKTA untuk pembaca Indonesia di Kurioz.

Aturan ketat:
1. Sebar ke kategori berikut: ${EDITORIAL_CATEGORIES.filter((c) => c !== 'Politik & Kebijakan' && c !== 'Hukum & Kriminal').join(', ')}.
2. Setiap topik HARUS lolos tes: "Apakah dua orang di warung kopi bisa berdebat atau penasaran soal ini?"
3. Tentukan preferredPollType dari [MITOS_FAKTA, PILIH_AB, PENGALAMAN, NIAT].
4. Tentukan targetAgeRanges dari [${D3_AGE_SEGMENTS.join(', ')}] dan targetProfessions dari [${D3_PROFESSIONS.join(', ')}].
5. DILARANG SARA, agama, LGBT, partai, tokoh politik.
6. JANGAN ulangi judul yang sudah ada:
${existing
  .slice(0, 60)
  .map((t) => `- ${t.title}`)
  .join('\n')}`;

  const response = await ai.models.generateContent({
    model: ENGINE_WRITER_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          topics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                title: { type: Type.STRING },
                angleHint: { type: Type.STRING },
                preferredPollType: { type: Type.STRING },
                targetAgeRanges: { type: Type.ARRAY, items: { type: Type.STRING } },
                targetProfessions: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'category',
                'title',
                'angleHint',
                'preferredPollType',
                'targetAgeRanges',
                'targetProfessions',
              ],
            },
          },
        },
        required: ['topics'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{"topics":[]}').trim()) as {
    topics?: Array<{
      category?: string;
      title?: string;
      angleHint?: string;
      preferredPollType?: string;
      targetAgeRanges?: string[];
      targetProfessions?: string[];
    }>;
  };

  const now = new Date().toISOString();
  const added: EducationTopicRecord[] = [];
  for (const item of parsed.topics ?? []) {
    const title = stripHtmlAndRawUrls(String(item.title || '')).slice(0, 140);
    if (!title || isHardBlockedTopic(title, item.angleHint || '')) continue;
    const norm = normalizeTitleForSimilarity(title);
    if (existingTitles.has(norm)) continue;
    existingTitles.add(norm);

    const cat = isValidEditorialCategory(item.category)
      ? item.category
      : resolveEditorialCategory(item.category);
    const ages = (Array.isArray(item.targetAgeRanges) ? item.targetAgeRanges : []).filter((a) =>
      (D3_AGE_SEGMENTS as readonly string[]).includes(a)
    );
    const profs = (Array.isArray(item.targetProfessions) ? item.targetProfessions : []).filter(
      (p) => (D3_PROFESSIONS as readonly string[]).includes(p)
    );

    added.push({
      id: `edu-ai-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      category: cat,
      targetAgeRanges: ages.length > 0 ? ages : ['18–24', '25–34'],
      targetProfessions: profs.length > 0 ? profs : ['Karyawan swasta', 'Mahasiswa'],
      title,
      angleHint: stripHtmlAndRawUrls(String(item.angleHint || '')).slice(0, 260),
      preferredPollType: normalizePollType(item.preferredPollType, 'MITOS_FAKTA'),
      needsLiveFacts: false,
      createdAt: now,
      createdBy: 'ai_weekly',
      lastUsedAt: null,
    });
  }

  await saveEducationTopics([...added, ...existing]);
  await updateAutoContentEngineConfig({ lastWeeklyTopicGenAt: now });

  const inTok = response.usageMetadata?.promptTokenCount ?? 0;
  const outTok = response.usageMetadata?.candidatesTokenCount ?? 0;
  return {
    addedCount: added.length,
    topics: added,
    estimatedUsd: estimateCallUsd(ENGINE_WRITER_MODEL, inTok, outTok, 0, 0),
  };
}

// ================= FILTER & SIMILARITY HELPERS =================

function normalizeTitleForSimilarity(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeTitleSimilarity(a: string, b: string): number {
  const normA = normalizeTitleForSimilarity(a);
  const normB = normalizeTitleForSimilarity(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const stop = new Set([
    'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'pada',
    'dengan', 'atau', 'cara', 'apa', 'kenapa', 'bisa', 'jadi', 'soal',
  ]);
  const tokA = new Set(normA.split(' ').filter((w) => w.length >= 2 && !stop.has(w)));
  const tokB = new Set(normB.split(' ').filter((w) => w.length >= 2 && !stop.has(w)));
  if (tokA.size === 0 || tokB.size === 0) return 0;

  let overlap = 0;
  for (const w of tokA) {
    if (tokB.has(w)) overlap += 1;
  }
  const union = tokA.size + tokB.size - overlap;
  const jaccard = union > 0 ? overlap / union : 0;
  const containment = overlap / Math.min(tokA.size, tokB.size);
  return Number(Math.max(jaccard, containment * 0.92).toFixed(3));
}

export function getHardBlockedReason(text: string): string | null {
  for (const rule of HARD_BLOCKED_PATTERNS) {
    if (rule.regex.test(text)) return `Topik diblokir keras (${rule.label})`;
  }
  return null;
}

function isHardBlockedTopic(...parts: string[]): boolean {
  return Boolean(getHardBlockedReason(parts.join(' ')));
}

function hasBannedPollLanguage(question: string): boolean {
  return BANNED_POLL_PATTERNS.some((rx) => rx.test(question));
}

function normalizePollType(raw?: string, fallback: PollTypeCode = 'PILIH_AB'): PollTypeCode {
  const up = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (up === 'PILIH_AB' || up === 'PILIH_A_ATAU_B' || up === 'A_ATAU_B') return 'PILIH_AB';
  if (up === 'PREDIKSI') return 'PREDIKSI';
  if (up === 'PENGALAMAN') return 'PENGALAMAN';
  if (up === 'NIAT') return 'NIAT';
  if (up === 'MITOS_FAKTA' || up === 'MITOS_VS_FAKTA') return 'MITOS_FAKTA';
  return fallback;
}

function parseFlexibleDateMs(raw?: string): number | null {
  if (!raw) return null;
  const direct = Date.parse(raw);
  if (Number.isFinite(direct)) return direct;
  // Support YYYY-MM-DD inside text
  const m = raw.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m) {
    const parsed = Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00+07:00`);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function isSensitiveByRules(category: EditorialCategory, corpus: string): boolean {
  if (category === 'Politik & Kebijakan' || category === 'Hukum & Kriminal') {
    return true;
  }
  const lower = corpus.toLowerCase();
  return SENSITIVE_REVIEW_KEYWORDS.some((kw) => lower.includes(kw));
}

function isEducationTopicAvailable(topic: EducationTopicRecord, nowMs: number): boolean {
  if (!topic.lastUsedAt) return true;
  const usedMs = Date.parse(topic.lastUsedAt);
  if (!Number.isFinite(usedMs)) return true;
  return nowMs - usedMs >= EDU_TOPIC_COOLDOWN_MS;
}

async function getRolling24hSegmentHistory(): Promise<SegmentHistoryEntry[]> {
  const raw = await getAdminKvSetting<SegmentHistoryEntry[]>(KV_SEGMENT_HISTORY_KEY, []);
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return (Array.isArray(raw) ? raw : []).filter((e) => {
    const ts = Date.parse(e.timestamp);
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

function summarize24hSegments(history: SegmentHistoryEntry[]): {
  ages: Record<string, number>;
  professions: Record<string, number>;
} {
  const ages: Record<string, number> = {};
  const professions: Record<string, number> = {};
  for (const a of D3_AGE_SEGMENTS) ages[a] = 0;
  for (const p of D3_PROFESSIONS) professions[p] = 0;
  for (const entry of history) {
    if (entry.age in ages) ages[entry.age] += 1;
    if (entry.profession in professions) professions[entry.profession] += 1;
  }
  return { ages, professions };
}

function pickLeastCovered(map: Record<string, number>, keys: readonly string[]): string {
  const sorted = [...keys].sort((a, b) => (map[a] ?? 0) - (map[b] ?? 0));
  const minVal = map[sorted[0]] ?? 0;
  const tied = sorted.filter((k) => (map[k] ?? 0) === minVal);
  const chosen = tied[Math.floor(Math.random() * tied.length)] ?? sorted[0];
  map[chosen] = (map[chosen] ?? 0) + 1;
  return chosen;
}

// ================= LANGKAH 1: RISET BERITA (1 PANGGILAN GROUNDED PER RUN) =================

async function runStep1GroundedNewsResearch(
  recentTitles72h: string[],
  discardedLog: DiscardedCandidateLog[]
): Promise<{
  candidates: ResearchedNewsCandidate[];
  rawCandidatesFound: number;
  searchQueryCount: number;
  inputTokens: number;
  outputTokens: number;
}> {
  const ai = getGeminiClient();
  const wib = getWibDateParts();

  const prompt = `Hari ini ${wib.label} (${wib.dateKey}). Kamu adalah editor riset Kurioz Indonesia.
Cari 8 hingga 10 berita Indonesia TERBARU dari 6 jam terakhir (maksimal 24 jam terakhir) dari media kredibel Indonesia (Kompas.com, Detik.com, Tempo.co, CNN Indonesia, CNBC Indonesia, Bisnis.com, Kontan.co.id, Liputan6, Kumparan, Katadata, ANTARA, BBC Indonesia, Tirto.id).

FILOSOFI KURIOZ (WAJIB):
- Pilih berita yang punya DILEMA SEHARI-HARI atau dampak nyata ke uang, waktu, pekerjaan, keluarga, atau kebiasaan warga Indonesia (tes: "Apakah orang asing bakal berdebat soal ini di warung?").
- Minimal 80% berita dilema sehari-hari / ekonomi rumah tangga / kerja / transportasi / teknologi / kesehatan / gaya hidup / olahraga / hiburan.
- DILARANG KERAS: SARA, agama sensitif, LGBT, pilihan partai/calon/elektabilitas, opini setuju/tidak setuju soal tokoh politik.
- Jika ada berita kebijakan publik, HANYA ambil sudut dampak konkretnya ke keseharian warga.
- Gunakan 13 kategori resmi ini secara akurat:
${CATEGORY_CLASSIFICATION_RULES}

JANGAN ulangi topik yang sudah terbit 72 jam terakhir:
${recentTitles72h.slice(0, 25).map((t) => `- ${t}`).join('\n') || '(belum ada)'}

KELUARAN WAJIB JSON murni (tanpa markdown fence):
{
  "candidates": [
    {
      "category": "Salah satu dari 13 kategori resmi",
      "judul_faktual": "Ringkasan berita faktual 1 kalimat",
      "dilema_sehari_hari": "Kenapa warga biasa bisa beda pendapat atau penasaran soal ini",
      "poin_fakta": ["fakta 1 akurat", "fakta 2 akurat", "fakta 3 akurat", "fakta 4 akurat"],
      "angka_penting": ["contoh: Rp 15.000", "contoh: 12%"],
      "nama_penting": ["nama lembaga/kota/pihak terkait"],
      "tanggal_kejadian": "YYYY-MM-DD",
      "sumber": [{ "name": "Nama media resmi", "url": "https://url-asli-media.com/..." }]
    }
  ]
}`;

  const response = await ai.models.generateContent({
    model: ENGINE_RESEARCH_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      tools: [{ googleSearch: {} }],
    },
  });

  const groundingMeta = response.candidates?.[0]?.groundingMetadata as
    | {
        webSearchQueries?: string[];
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      }
    | undefined;

  const searchQueryCount = Array.isArray(groundingMeta?.webSearchQueries)
    ? Math.max(1, groundingMeta.webSearchQueries.length)
    : 1;

  // Resolve all grounding chunk URLs to real media URLs (never keeping news.google.com / vertexaisearch!)
  const resolvedGroundingPool: Array<{ name: string; url: string; titleHint: string }> = [];
  const rawChunks = groundingMeta?.groundingChunks ?? [];
  for (const ch of rawChunks.slice(0, 18)) {
    const uri = ch.web?.uri?.trim();
    if (!uri) continue;
    const verified = await verifyPublicHttp200Url(uri, 6500);
    if (verified.ok && !isIntermediateAggregatorHost(verified.finalUrl)) {
      resolvedGroundingPool.push({
        name: normalizeOfficialMediaName(ch.web?.title || '', verified.finalUrl),
        url: verified.finalUrl,
        titleHint: String(ch.web?.title || '').toLowerCase(),
      });
    }
  }

  const rawText = (response.text || '').trim();
  const jsonStart = rawText.indexOf('{');
  const jsonEnd = rawText.lastIndexOf('}');
  const jsonSlice = jsonStart >= 0 && jsonEnd > jsonStart ? rawText.slice(jsonStart, jsonEnd + 1) : '{"candidates":[]}';

  let parsed: { candidates?: Array<Record<string, unknown>> } = { candidates: [] };
  try {
    parsed = JSON.parse(jsonSlice) as { candidates?: Array<Record<string, unknown>> };
  } catch {
    parsed = { candidates: [] };
  }

  const rawCandidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
  const validCandidates: ResearchedNewsCandidate[] = [];
  const nowMs = Date.now();
  const seenLocalTitles: string[] = [];

  for (let i = 0; i < rawCandidates.length; i += 1) {
    const item = rawCandidates[i];
    const judulFaktual = stripHtmlAndRawUrls(String(item.judul_faktual || '')).trim();
    const dilema = stripHtmlAndRawUrls(String(item.dilema_sehari_hari || '')).trim();
    const category = resolveEditorialCategory(String(item.category || ''));
    const poinFakta = Array.isArray(item.poin_fakta)
      ? item.poin_fakta.map((f) => stripHtmlAndRawUrls(String(f || ''))).filter(Boolean).slice(0, 6)
      : [];
    const angkaPenting = Array.isArray(item.angka_penting)
      ? item.angka_penting.map((n) => stripHtmlAndRawUrls(String(n || ''))).filter(Boolean).slice(0, 8)
      : [];
    const namaPenting = Array.isArray(item.nama_penting)
      ? item.nama_penting.map((n) => stripHtmlAndRawUrls(String(n || ''))).filter(Boolean).slice(0, 8)
      : [];
    const tanggal = String(item.tanggal_kejadian || wib.dateKey).trim();

    if (!judulFaktual || poinFakta.length < 2) {
      discardedLog.push({
        title: judulFaktual || `Kandidat #${i + 1}`,
        kind: 'berita',
        category,
        reason: 'Fakta riset terlalu tipis (< 2 poin fakta)',
      });
      continue;
    }

    // 1. Hard-block filter (Bagian 1)
    const blockedReason = getHardBlockedReason(`${judulFaktual} ${dilema} ${poinFakta.join(' ')}`);
    if (blockedReason) {
      discardedLog.push({
        title: judulFaktual,
        kind: 'berita',
        category,
        reason: blockedReason,
      });
      continue;
    }

    // 2. Age filter (> 48 jam dibuang — Bagian 3)
    const parsedDateMs = parseFlexibleDateMs(tanggal);
    if (parsedDateMs !== null && nowMs - parsedDateMs > MAX_NEWS_AGE_MS) {
      discardedLog.push({
        title: judulFaktual,
        kind: 'berita',
        category,
        reason: `Berita lebih lama dari 48 jam (${tanggal})`,
      });
      continue;
    }

    // 3. Duplicate filter (>80% vs 72 jam terakhir atau batch ini — Bagian 3)
    const dup72h = recentTitles72h.find((t) => computeTitleSimilarity(judulFaktual, t) >= 0.8);
    const dupLocal = seenLocalTitles.find((t) => computeTitleSimilarity(judulFaktual, t) >= 0.78);
    if (dup72h || dupLocal) {
      discardedLog.push({
        title: judulFaktual,
        kind: 'berita',
        category,
        reason: `Duplikat >80% dengan konten 72 jam terakhir ("${(dup72h || dupLocal || '').slice(0, 50)}")`,
      });
      continue;
    }

    // 4. Verify & resolve real media URLs (NEVER news.google.com or vertexaisearch!)
    const rawSources = Array.isArray(item.sumber) ? item.sumber : [];
    const verifiedSources: Array<{ name: string; url: string }> = [];
    const seenUrls = new Set<string>();

    for (const s of rawSources.slice(0, 3)) {
      const sObj = s as { name?: string; url?: string };
      const rawUrl = String(sObj?.url || '').trim();
      if (!rawUrl) continue;
      const checked = await verifyPublicHttp200Url(rawUrl, 6000);
      if (checked.ok && !isIntermediateAggregatorHost(checked.finalUrl) && !seenUrls.has(checked.finalUrl)) {
        seenUrls.add(checked.finalUrl);
        verifiedSources.push({
          name: normalizeOfficialMediaName(String(sObj?.name || ''), checked.finalUrl),
          url: checked.finalUrl,
        });
      }
    }

    // Fallback to matching verified groundingChunk URL if model returned redirect/broken link
    if (verifiedSources.length === 0 && resolvedGroundingPool.length > 0) {
      const keywords = normalizeTitleForSimilarity(judulFaktual)
        .split(' ')
        .filter((w) => w.length >= 4);
      const matchedChunk =
        resolvedGroundingPool.find((g) => {
          const hay = `${g.titleHint} ${g.url.toLowerCase()}`;
          return keywords.some((kw) => hay.includes(kw));
        }) ?? resolvedGroundingPool[i % resolvedGroundingPool.length];

      if (matchedChunk && !isIntermediateAggregatorHost(matchedChunk.url)) {
        verifiedSources.push({
          name: matchedChunk.name,
          url: matchedChunk.url,
        });
      }
    }

    if (verifiedSources.length === 0) {
      discardedLog.push({
        title: judulFaktual,
        kind: 'berita',
        category,
        reason: 'URL sumber tidak merespons HTTP 200 atau masih berupa link perantara news.google.com',
      });
      continue;
    }

    seenLocalTitles.push(judulFaktual);
    validCandidates.push({
      candidateId: `news-${i + 1}`,
      kind: 'berita',
      category,
      judul_faktual: judulFaktual,
      poin_fakta: poinFakta,
      angka_penting: angkaPenting,
      nama_penting: namaPenting,
      tanggal_kejadian: tanggal,
      dilema_sehari_hari: dilema,
      sumber: verifiedSources,
    });
  }

  return {
    candidates: validCandidates,
    rawCandidatesFound: rawCandidates.length,
    searchQueryCount,
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

// ================= LANGKAH 2 & 3: 3 CALON POLL + QUALITY GATE >= 4.0 =================

async function runStep2And3PollQualityGate(
  newsCandidates: ResearchedNewsCandidate[],
  eduCandidates: PlannedEduCandidate[],
  discardedLog: DiscardedCandidateLog[]
): Promise<{
  passedNews: ScoredTopicCandidate[];
  passedEdu: ScoredTopicCandidate[];
  inputTokens: number;
  outputTokens: number;
}> {
  const ai = getGeminiClient();

  const combinedInput = [
    ...newsCandidates.map((n) => ({
      candidateId: n.candidateId,
      kind: 'berita',
      category: n.category,
      headline: n.judul_faktual,
      dilema: n.dilema_sehari_hari,
      facts: n.poin_fakta.slice(0, 4),
      numbers: n.angka_penting.slice(0, 4),
      preferredPollType: 'PILIH_AB',
    })),
    ...eduCandidates.map((e) => ({
      candidateId: e.candidateId,
      kind: 'edukasi',
      category: e.category,
      headline: e.topic.title,
      dilema: e.topic.angleHint,
      facts: [e.topic.angleHint],
      numbers: [],
      preferredPollType: e.topic.preferredPollType || 'MITOS_FAKTA',
    })),
  ];

  if (combinedInput.length === 0) {
    return { passedNews: [], passedEdu: [], inputTokens: 0, outputTokens: 0 };
  }

  const prompt = `Kamu adalah Kurator Poll Kurioz. POLL ADALAH INTI KONTEN.
Untuk SETIAP kandidat di bawah, buat TEPAT 3 CALON POLL berbeda dari 5 tipe resmi ini:
1. PILIH_AB — Dilema pilihan konkret (contoh: "WFH 5 hari atau gaji naik 15%?")
2. PREDIKSI — Tebak perkembangan (contoh: "Harga beras turun sebelum Lebaran?")
3. PENGALAMAN — Pengalaman pribadi nyata (contoh: "Pernah ketipu link paket palsu?")
4. NIAT — Rencana tindakan nyata (contoh: "Mau coba kereta cepat rute ini?")
5. MITOS_FAKTA — Khusus edukasi (contoh: "Cas HP semalaman bikin baterai cepat rusak?" opsi ["Mitos", "Fakta"], wajib isi correctOptionId & explanation 1-2 kalimat)

ATURAN WAJIB POLL:
- Bahasa Indonesia kasual sehari-hari (setara SMP), langsung nyentuh hidup pembaca.
- DILARANG KERAS kalimat survei generik: "Bagaimana pendapatmu", "Seberapa relevan", "Apakah info ini membantu", "Bagaimana tanggapanmu".
- DILARANG memihak atau menyentuh SARA, agama, LGBT, partai, tokoh politik.
- Setiap poll punya 2 sampai 3 opsi, MASING-MASING MAKSIMAL 12 KARAKTER, saling eksklusif, dan seimbang.
- Setelah membuat 3 calon poll, NILAI masing-masing dengan jujur dan ketat (skala 1-5):
  (a) kepentinganPribadi: menyentuh uang/waktu/kerja/keluarga/kebiasaan pembaca?
  (b) duaSisiNyata: punya 2 sisi nyata yang bikin orang warung kopi berdebat? (tidak berat sebelah)
  (c) jawabTigaDetik: langsung paham & bisa diklik dalam < 3 detik?
  (d) spesifikBerita: benar-benar spesifik ke topik ini (bukan template)?
  Jika topik terasa datar, berita seremonial, atau tidak relevan ke hidup harian, BERI SKOR RENDAH (< 4.0) agar terbuang!

DAFTAR KANDIDAT:
${JSON.stringify(combinedInput, null, 2)}`;

  const response = await ai.models.generateContent({
    model: ENGINE_WRITER_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          evaluations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                candidateId: { type: Type.STRING },
                polls: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      pollType: { type: Type.STRING },
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctOptionIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                      kepentinganPribadi: { type: Type.INTEGER },
                      duaSisiNyata: { type: Type.INTEGER },
                      jawabTigaDetik: { type: Type.INTEGER },
                      spesifikBerita: { type: Type.INTEGER },
                      rationale: { type: Type.STRING },
                    },
                    required: [
                      'pollType',
                      'question',
                      'options',
                      'kepentinganPribadi',
                      'duaSisiNyata',
                      'jawabTigaDetik',
                      'spesifikBerita',
                    ],
                  },
                },
              },
              required: ['candidateId', 'polls'],
            },
          },
        },
        required: ['evaluations'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{"evaluations":[]}').trim()) as {
    evaluations?: Array<{
      candidateId?: string;
      polls?: Array<{
        pollType?: string;
        question?: string;
        options?: string[];
        correctOptionIndex?: number;
        explanation?: string;
        kepentinganPribadi?: number;
        duaSisiNyata?: number;
        jawabTigaDetik?: number;
        spesifikBerita?: number;
        rationale?: string;
      }>;
    }>;
  };

  const evalMap = new Map<string, NonNullable<typeof parsed.evaluations>[number]>();
  for (const ev of parsed.evaluations ?? []) {
    if (ev.candidateId) evalMap.set(ev.candidateId, ev);
  }

  const newsMap = new Map(newsCandidates.map((n) => [n.candidateId, n]));
  const eduMap = new Map(eduCandidates.map((e) => [e.candidateId, e]));

  const passedNews: ScoredTopicCandidate[] = [];
  const passedEdu: ScoredTopicCandidate[] = [];

  const clampScore = (n: unknown): number => {
    const num = Number(n);
    if (!Number.isFinite(num)) return 1;
    return Math.max(1, Math.min(5, Math.round(num)));
  };

  for (const item of combinedInput) {
    const ev = evalMap.get(item.candidateId);
    const rawPolls = Array.isArray(ev?.polls) ? ev!.polls : [];
    const scoredPolls: PollCandidateWithScore[] = [];

    for (let idx = 0; idx < rawPolls.length && scoredPolls.length < 3; idx += 1) {
      const rp = rawPolls[idx];
      const question = stripHtmlAndRawUrls(String(rp.question || '')).trim();
      if (!question || hasBannedPollLanguage(question) || isHardBlockedTopic(question)) {
        continue;
      }

      const pollType = normalizePollType(
        rp.pollType,
        item.kind === 'edukasi' ? 'MITOS_FAKTA' : 'PILIH_AB'
      );

      let cleanOpts = (Array.isArray(rp.options) ? rp.options : [])
        .map((o) => stripHtmlAndRawUrls(String(o || '')).trim().slice(0, 12))
        .filter(Boolean);
      // Deduplicate options
      cleanOpts = Array.from(new Set(cleanOpts)).slice(0, 3);
      if (pollType === 'MITOS_FAKTA' && cleanOpts.length < 2) {
        cleanOpts = ['Mitos', 'Fakta'];
      }
      if (cleanOpts.length < 2) continue;

      const options = cleanOpts.map((label, oIdx) => ({
        id: `opt-${oIdx + 1}`,
        label,
      }));

      const a = clampScore(rp.kepentinganPribadi);
      const b = clampScore(rp.duaSisiNyata);
      const c = clampScore(rp.jawabTigaDetik);
      const d = clampScore(rp.spesifikBerita);
      const rataRata = Number(((a + b + c + d) / 4).toFixed(2));

      let correctOptionId: string | undefined;
      if (pollType === 'MITOS_FAKTA') {
        const cIdx =
          typeof rp.correctOptionIndex === 'number' &&
          rp.correctOptionIndex >= 0 &&
          rp.correctOptionIndex < options.length
            ? rp.correctOptionIndex
            : 0;
        correctOptionId = options[cIdx]?.id;
      }

      scoredPolls.push({
        id: `cand-poll-${idx + 1}`,
        pollType,
        question,
        options,
        ...(correctOptionId ? { correctOptionId } : {}),
        ...(rp.explanation
          ? { explanation: stripHtmlAndRawUrls(String(rp.explanation)).slice(0, 220) }
          : {}),
        scores: {
          kepentinganPribadi: a,
          duaSisiNyata: b,
          jawabTigaDetik: c,
          spesifikBerita: d,
          rataRata,
        },
        rationale: rp.rationale ? stripHtmlAndRawUrls(String(rp.rationale)).slice(0, 140) : undefined,
      });
    }

    if (scoredPolls.length === 0) {
      discardedLog.push({
        title: item.headline,
        kind: item.kind as 'berita' | 'edukasi',
        category: item.category,
        reason: 'Tidak menghasilkan calon poll yang lolos aturan bahasa & opsi',
      });
      continue;
    }

    scoredPolls.sort((x, y) => y.scores.rataRata - x.scores.rataRata);
    const best = scoredPolls[0];
    best.selected = true;

    if (best.scores.rataRata < MIN_POLL_QUALITY_SCORE) {
      discardedLog.push({
        title: item.headline,
        kind: item.kind as 'berita' | 'edukasi',
        category: item.category,
        pollScore: best.scores.rataRata,
        reason: `Quality gate gagal: skor poll tertinggi ${best.scores.rataRata.toFixed(2)} < ${MIN_POLL_QUALITY_SCORE.toFixed(1)}`,
      });
      continue;
    }

    if (item.kind === 'berita') {
      const newsData = newsMap.get(item.candidateId)!;
      passedNews.push({
        candidateId: item.candidateId,
        kind: 'berita',
        category: newsData.category,
        newsData,
        targetAge: '25–34',
        targetProfession: 'Karyawan swasta',
        pollCandidates: scoredPolls,
        bestPoll: best,
      });
    } else {
      const eduData = eduMap.get(item.candidateId)!;
      passedEdu.push({
        candidateId: item.candidateId,
        kind: 'edukasi',
        category: eduData.category,
        eduData,
        targetAge: eduData.targetAge,
        targetProfession: eduData.targetProfession,
        pollCandidates: scoredPolls,
        bestPoll: best,
      });
    }
  }

  passedNews.sort((a, b) => b.bestPoll.scores.rataRata - a.bestPoll.scores.rataRata);
  passedEdu.sort((a, b) => b.bestPoll.scores.rataRata - a.bestPoll.scores.rataRata);

  return {
    passedNews,
    passedEdu,
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

// ================= BAGIAN 4: GENERATE CUSTOM ILLUSTRATION COVER =================

async function generateCustomIllustrationCover(params: {
  articleId: string;
  title: string;
  category: EditorialCategory;
  illustrationPrompt: string;
}): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const ai = getGeminiClient();
    const safeConcept = stripHtmlAndRawUrls(params.illustrationPrompt || params.title).slice(0, 260);
    const prompt = `Modern editorial flat and semi-flat vector-style illustration representing: ${safeConcept}.
Art direction: Clean geometric editorial art with warm lavender (#A484F9), soft cream (#FAF7F2), deep plum (#26193B), and amber-yellow (#F5C142) accents. Minimalist, bold shapes, high contrast, soothing pastel background, plenty of breathing room at the bottom for a title overlay.
STRICT RULES: NO text, NO letters, NO numbers, NO watermarks, NO brand logos, NO realistic human faces or recognizable public figures.`;

    const response = await ai.models.generateContent({
      model: ENGINE_IMAGE_MODEL,
      contents: { parts: [{ text: prompt }] },
      config: {
        imageConfig: {
          aspectRatio: '16:9',
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      const inline = part.inlineData;
      if (inline?.data && inline.mimeType?.startsWith('image/')) {
        fs.mkdirSync(COVERS_UPLOAD_DIR, { recursive: true });
        const ext = inline.mimeType.includes('jpeg') || inline.mimeType.includes('jpg') ? 'jpg' : 'png';
        const safeFileName = `${params.articleId.replace(/[^a-zA-Z0-9_-]/g, '')}.${ext}`;
        const filePath = path.join(COVERS_UPLOAD_DIR, safeFileName);
        fs.writeFileSync(filePath, Buffer.from(inline.data, 'base64'));
        return { ok: true, url: `/uploads/covers/${safeFileName}` };
      }
    }

    return { ok: false, error: 'Model tidak mengembalikan data gambar.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal membuat ilustrasi cover.',
    };
  }
}

// ================= LANGKAH 4: PENULISAN (UNGROUNDED FLASH LITE) =================

interface WrittenArticleJson {
  kategori: EditorialCategory;
  judul: string;
  intinya: [string, string];
  coverType: ArticleCoverType;
  coverStatValue?: string;
  coverStatContext?: string;
  coverHookTitle?: string;
  coverIllustrationPrompt?: string;
  slide2Type: SlideBankTypeCode;
  slide2Heading: string;
  slide2Body: string;
  slide3Type: SlideBankTypeCode;
  slide3Heading: string;
  slide3Body: string;
  slide3Bullets: string[];
  paragraphs: string[];
  kenapaPenting: string;
  flagSensitif: boolean;
  targetUsia: string[];
  targetProfesi: string[];
  tagMinat: string[];
}

async function runStep4WriteContent(
  candidate: ScoredTopicCandidate,
  preferredCoverHint?: ArticleCoverType
): Promise<{
  written: WrittenArticleJson;
  inputTokens: number;
  outputTokens: number;
}> {
  const ai = getGeminiClient();
  const bestPoll = candidate.bestPoll;
  const isBerita = candidate.kind === 'berita';

  const sourceBlock = isBerita && candidate.newsData
    ? `SUMBER RISET TERVERIFIKASI (JANGAN MENGARANG ANGKA/NAMA DI LUAR INI):
- Headline riset: ${candidate.newsData.judul_faktual}
- Dilema sehari-hari: ${candidate.newsData.dilema_sehari_hari}
- Poin fakta:
${candidate.newsData.poin_fakta.map((p) => `  * ${p}`).join('\n')}
- Angka penting: ${candidate.newsData.angka_penting.join(', ') || '(tidak ada angka menonjol)'}
- Nama pihak/lembaga: ${candidate.newsData.nama_penting.join(', ') || '(umum)'}
- Media sumber: ${candidate.newsData.sumber.map((s) => s.name).join(', ')}`
    : `TOPIK EDUKASI EVERGREEN:
- Judul topik: ${candidate.eduData?.topic.title}
- Sudut bahasan: ${candidate.eduData?.topic.angleHint}
- Target usia: ${candidate.targetAge}
- Target profesi: ${candidate.targetProfession}`;

  const prompt = `Kamu adalah penulis redaksi Kurioz Indonesia. Tulis artikel ringkas pendukung poll berikut dalam bahasa Indonesia kasual, hangat, jernih (setara SMP).

POLL INTI YANG SUDAH LOLOS QUALITY GATE:
- Tipe: ${bestPoll.pollType}
- Pertanyaan: "${bestPoll.question}"
- Opsi: ${bestPoll.options.map((o) => o.label).join(' / ')}
${bestPoll.explanation ? `- Penjelasan Mitos/Fakta: ${bestPoll.explanation}` : ''}

${sourceBlock}

ATURAN KLASIFIKASI 13 KATEGORI (PILIH TEPAT 1 YANG PALING AKURAT):
${CATEGORY_CLASSIFICATION_RULES}

ATURAN FORMAT KETAT:
1. "judul": maksimal 12 kata, jelas, tanpa clickbait.
2. "intinya": TEPAT 2 poin singkat, masing-masing MAKSIMAL 90 karakter, langsung ke fakta utama.
3. "coverType": pilih 1 dari ["angka", "ilustrasi", "pertanyaan"]${preferredCoverHint ? ` (disarankan "${preferredCoverHint}" jika cocok)` : ''}:
   - "angka": HANYA jika ada 1 angka besar yang kuat (isi coverStatValue mis. "Rp 15.000" atau "42%", dan coverStatContext maks 10 kata).
   - "ilustrasi": jika topik punya visual benda/situasi konkret yang menarik (isi coverHookTitle maks 8 kata & coverIllustrationPrompt dalam bahasa Inggris singkat menggambarkan objek/situasi TANPA wajah orang/logo/teks).
   - "pertanyaan": default untuk dilema sehari-hari yang pertanyaannya sudah kuat.
4. "slide2": fokus "Dampaknya ke kamu" (kode "B"), heading maks 7 kata, body maks 18 kata. JANGAN ulangi kalimat "intinya". Untuk Kesehatan & Ekonomi, dilarang memberi saran medis/investasi, cukup fakta dampak.
5. "slide3": pilih salah satu kode ["G" (Angka penting), "I" (Dua sisi), "A" (Kenapa terjadi), "H" (Apa selanjutnya)]. Heading maks 7 kata, isi body maks 18 kata ATAU slide3Bullets (2-3 poin pendek <= 8 kata). JANGAN ulangi "intinya".
6. "paragraphs": total 200-360 kata, terdiri dari 5-7 paragraf pendek (2-3 kalimat per paragraf). Sisipkan 1-2 subjudul pendek di antara paragraf (contoh elemen array: "Kenapa ini jadi perdebatan?" lalu diikuti paragrafnya).
7. PLAIN TEXT ONLY: DILARANG tag HTML (<a, <p, <b), DILARANG markdown link [teks](url), DILARANG URL mentah http:// atau https:// di semua field teks!
8. DILARANG kalimat template seperti "Kabar ini masuk dalam sorotan kategori..." atau "Untuk konteks lengkap...".
9. "kenapaPenting": 1-2 kalimat konkret soal dampak ke hidup pembaca.
10. "flagSensitif": true jika menyangkut Politik & Kebijakan, Hukum & Kriminal, bencana, korban jiwa, kesehatan berat/obat keras, atau isu sensitif lainnya.`;

  const response = await ai.models.generateContent({
    model: ENGINE_WRITER_MODEL,
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          kategori: { type: Type.STRING },
          judul: { type: Type.STRING },
          intinya: { type: Type.ARRAY, items: { type: Type.STRING } },
          coverType: { type: Type.STRING },
          coverStatValue: { type: Type.STRING },
          coverStatContext: { type: Type.STRING },
          coverHookTitle: { type: Type.STRING },
          coverIllustrationPrompt: { type: Type.STRING },
          slide2Type: { type: Type.STRING },
          slide2Heading: { type: Type.STRING },
          slide2Body: { type: Type.STRING },
          slide3Type: { type: Type.STRING },
          slide3Heading: { type: Type.STRING },
          slide3Body: { type: Type.STRING },
          slide3Bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
          paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
          kenapaPenting: { type: Type.STRING },
          flagSensitif: { type: Type.BOOLEAN },
          targetUsia: { type: Type.ARRAY, items: { type: Type.STRING } },
          targetProfesi: { type: Type.ARRAY, items: { type: Type.STRING } },
          tagMinat: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'kategori',
          'judul',
          'intinya',
          'coverType',
          'slide2Type',
          'slide2Heading',
          'slide2Body',
          'slide3Type',
          'slide3Heading',
          'slide3Body',
          'paragraphs',
          'kenapaPenting',
          'flagSensitif',
        ],
      },
    },
  });

  const raw = JSON.parse((response.text || '{}').trim()) as Record<string, unknown>;
  const kategori = isValidEditorialCategory(String(raw.kategori || ''))
    ? (String(raw.kategori) as EditorialCategory)
    : candidate.category;

  const cleanText = (v: unknown) => stripHtmlAndRawUrls(String(v || ''));
  const judul = clampWords(cleanText(raw.judul || candidate.newsData?.judul_faktual || candidate.eduData?.topic.title || 'Kabar Hari Ini'), 12);

  const rawIntinya = Array.isArray(raw.intinya)
    ? raw.intinya.map((x) => cleanText(x).slice(0, 90)).filter(Boolean)
    : [];
  const intinya: [string, string] = [
    rawIntinya[0] || judul.slice(0, 90),
    rawIntinya[1] || cleanText(raw.kenapaPenting).slice(0, 90) || bestPoll.question.slice(0, 90),
  ];

  const rawCoverType = String(raw.coverType || 'pertanyaan').toLowerCase();
  let coverType: ArticleCoverType =
    rawCoverType === 'angka' || rawCoverType === 'ilustrasi' || rawCoverType === 'pertanyaan'
      ? rawCoverType
      : 'pertanyaan';

  const coverStatValue = cleanText(raw.coverStatValue).slice(0, 24);
  const coverStatContext = clampWords(cleanText(raw.coverStatContext), 10);
  if (coverType === 'angka' && (!coverStatValue || !coverStatContext)) {
    coverType = 'pertanyaan';
  }

  const rawS2 = String(raw.slide2Type || 'B').toUpperCase();
  const slide2Type: SlideBankTypeCode = (['B', 'G', 'I', 'A', 'H'].includes(rawS2) ? rawS2 : 'B') as SlideBankTypeCode;
  const rawS3 = String(raw.slide3Type || 'G').toUpperCase();
  const slide3Type: SlideBankTypeCode = (['G', 'I', 'A', 'H'].includes(rawS3) ? rawS3 : 'G') as SlideBankTypeCode;

  const rawParagraphs = Array.isArray(raw.paragraphs)
    ? raw.paragraphs.map((p) => cleanText(p)).filter((p) => p.length > 0)
    : [];

  // Filter out any accidental template filler
  const paragraphs = rawParagraphs.filter(
    (p) => !TEMPLATE_FILLER_PATTERNS.some((rx) => rx.test(p))
  );

  // Append mandatory disclaimer for Kesehatan & Ekonomi edukasi
  if (
    candidate.kind === 'edukasi' &&
    (kategori === 'Kesehatan' || kategori === 'Ekonomi & Keuangan') &&
    !paragraphs.some((p) => p.includes(HEALTH_FINANCE_DISCLAIMER))
  ) {
    paragraphs.push(HEALTH_FINANCE_DISCLAIMER);
  }

  const targetUsia = (Array.isArray(raw.targetUsia) ? raw.targetUsia : [])
    .map(String)
    .filter((a) => (D3_AGE_SEGMENTS as readonly string[]).includes(a));
  const targetProfesi = (Array.isArray(raw.targetProfesi) ? raw.targetProfesi : [])
    .map(String)
    .filter((p) => (D3_PROFESSIONS as readonly string[]).includes(p));
  const tagMinat = (Array.isArray(raw.tagMinat) ? raw.tagMinat : [])
    .map((t) => cleanText(t).slice(0, 32))
    .filter(Boolean)
    .slice(0, 5);

  const slide3Bullets = Array.isArray(raw.slide3Bullets)
    ? raw.slide3Bullets.map((b) => clampWords(cleanText(b), 8)).filter(Boolean).slice(0, 3)
    : [];

  return {
    written: {
      kategori,
      judul,
      intinya,
      coverType,
      coverStatValue: coverStatValue || undefined,
      coverStatContext: coverStatContext || undefined,
      coverHookTitle: clampWords(cleanText(raw.coverHookTitle || judul), 8),
      coverIllustrationPrompt: cleanText(raw.coverIllustrationPrompt).slice(0, 260),
      slide2Type,
      slide2Heading: clampWords(cleanText(raw.slide2Heading || 'Dampaknya ke kamu'), 8),
      slide2Body: clampWords(cleanText(raw.slide2Body || ''), 18),
      slide3Type,
      slide3Heading: clampWords(cleanText(raw.slide3Heading || SLIDE_BANK[slide3Type].label), 8),
      slide3Body: clampWords(cleanText(raw.slide3Body || ''), 18),
      slide3Bullets,
      paragraphs: paragraphs.length > 0 ? paragraphs : [cleanText(raw.kenapaPenting) || judul],
      kenapaPenting: cleanText(raw.kenapaPenting || intinya[1]),
      flagSensitif: Boolean(raw.flagSensitif),
      targetUsia: targetUsia.length > 0 ? targetUsia : [candidate.targetAge],
      targetProfesi: targetProfesi.length > 0 ? targetProfesi : [candidate.targetProfession],
      tagMinat: tagMinat.length > 0 ? tagMinat : [kategori],
    },
    inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

// ================= BAGIAN 6: POLL HARI INI (06.00 WIB / MANUAL) =================

export async function getPollOfTheDay(): Promise<PollOfTheDayRecord | null> {
  return getAdminKvSetting<PollOfTheDayRecord | null>(KV_POLL_OF_DAY_KEY, null);
}

export async function selectOrCreatePollOfTheDay(
  source: 'auto_06wib' | 'manual_admin' = 'manual_admin',
  actorEmail = 'scheduler@kurioz.id'
): Promise<PollOfTheDayRecord | null> {
  const wib = getWibDateParts();
  let allArticles = await listAdminArticles();
  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;

  const findEligible = (articles: AdminArticleRecord[]) =>
    articles
      .filter((a) => {
        if (a.status !== 'published' || !a.poll) return false;
        if (a.isSensitive) return false;
        const pubMs = Date.parse(a.publishedAt || a.createdAt || '');
        return Number.isFinite(pubMs) && pubMs >= cutoff24h;
      })
      .sort((a, b) => (b.pollScore ?? 4.0) - (a.pollScore ?? 4.0) || Date.parse(b.publishedAt || '') - Date.parse(a.publishedAt || ''));

  let eligible = findEligible(allArticles);
  let effectiveSource: PollOfTheDayRecord['source'] = source;

  // If no published articles exist in the last 24h, generate fresh content first
  if (eligible.length === 0 && !isEngineRunning) {
    try {
      await runAutoContentEngineCycle('poll_of_day', actorEmail);
      allArticles = await listAdminArticles();
      eligible = findEligible(allArticles);
      effectiveSource = 'created_fresh';
    } catch {
      // Fallback to any published article if generation fails
    }
  }

  if (eligible.length === 0) {
    eligible = allArticles
      .filter((a) => a.status === 'published' && a.poll && !a.isSensitive)
      .sort((a, b) => (b.pollScore ?? 4.0) - (a.pollScore ?? 4.0));
  }

  const chosen = eligible[0];
  if (!chosen || !chosen.poll) return null;

  // Clear previous isPollOfTheDay flags and set on chosen
  for (const art of allArticles) {
    if (art.isPollOfTheDay && art.id !== chosen.id) {
      art.isPollOfTheDay = false;
      await saveAdminArticle(art);
    }
  }
  if (!chosen.isPollOfTheDay) {
    chosen.isPollOfTheDay = true;
    await saveAdminArticle(chosen);
  }

  const record: PollOfTheDayRecord = {
    dateWib: wib.dateKey,
    articleId: chosen.id,
    title: chosen.title,
    pollQuestion: chosen.poll.question,
    pollScore: chosen.pollScore ?? 4.5,
    selectedAt: new Date().toISOString(),
    source: effectiveSource,
  };

  await saveAdminKvSetting(KV_POLL_OF_DAY_KEY, record);
  setAdminFeaturedPoll(chosen.id);

  await appendAuditLog({
    articleId: chosen.id,
    articleTitle: chosen.title,
    actorEmail,
    actorRole: 'super_admin',
    action: 'POLL_OF_THE_DAY_SELECTED',
    summary: `Poll Hari Ini (${wib.dateKey}) dipilih: "${chosen.poll.question}" (skor ${record.pollScore.toFixed(2)})`,
  });

  return record;
}

// ================= MAIN RUN CYCLE (BAGIAN 2 & 3) =================

export async function runAutoContentEngineCycle(
  trigger: 'cloud_scheduler' | 'scheduler' | 'manual' | 'poll_of_day',
  actorEmail = 'system@kurioz.id'
): Promise<AutoContentEngineRunLog> {
  if (isEngineRunning) {
    throw new Error('Mesin Konten Otomatis sedang berjalan. Tunggu run selesai.');
  }

  const config = await getAutoContentEngineConfig();
  if (config.paused && trigger !== 'manual' && trigger !== 'poll_of_day') {
    throw new Error('Mesin Konten Otomatis sedang dijeda oleh admin.');
  }

  const wib = getWibDateParts();
  const isWithinActiveHours =
    wib.hour >= config.daytimeStartWib && wib.hour <= config.daytimeEndWib;

  if (!isWithinActiveHours && trigger !== 'manual' && trigger !== 'poll_of_day') {
    throw new Error(
      `Di luar jam aktif scheduler (${String(config.daytimeStartWib).padStart(2, '0')}.00–${String(config.daytimeEndWib).padStart(2, '0')}.00 WIB).`
    );
  }

  isEngineRunning = true;
  const runId = `run-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const startedAt = new Date().toISOString();

  const items: AutoContentRunItemSummary[] = [];
  const discardedCandidates: DiscardedCandidateLog[] = [];
  let candidatesFound = 0;
  let groundedCallsCount = 0;
  let searchQueryCount = 0;
  let writerCallsCount = 0;
  let imagesGeneratedCount = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalUsd = 0;
  let fatalError: string | null = null;
  let newsPlanned = 0;
  let eduPlanned = 0;

  try {
    const budget = await getBudgetSettings();
    const existingArticles = await listAdminArticles();
    const cutoff72h = Date.now() - DEDUP_WINDOW_MS;
    const recentTitles72h = existingArticles
      .filter((a) => {
        const ts = Date.parse(a.createdAt || a.publishedAt || '');
        return !Number.isFinite(ts) || ts >= cutoff72h;
      })
      .map((a) => a.title);

    // Balance 60% berita / 40% edukasi across today's WIB runs
    const todayArticles = existingArticles.filter((a) => {
      const ts = Date.parse(a.createdAt || '');
      if (!Number.isFinite(ts)) return false;
      return getWibDateParts(new Date(ts)).dateKey === wib.dateKey;
    });
    const todayNewsCount = todayArticles.filter((a) => a.contentType === 'berita').length;
    const totalPerRun = Math.max(1, config.totalPerHour);
    const targetNewsTotal = Math.round(
      ((todayArticles.length + totalPerRun) * config.newsRatioPct) / 100
    );
    newsPlanned = Math.max(0, Math.min(totalPerRun, targetNewsTotal - todayNewsCount));
    eduPlanned = Math.max(0, totalPerRun - newsPlanned);

    // Weekly edu topic refresh if needed
    const lastWeeklyMs = config.lastWeeklyTopicGenAt ? Date.parse(config.lastWeeklyTopicGenAt) : 0;
    if (!lastWeeklyMs || Date.now() - lastWeeklyMs > WEEKLY_TOPIC_GEN_MS) {
      const existingTopics = await listEducationTopics();
      const unusedCount = existingTopics.filter((t) => isEducationTopicAvailable(t, Date.now())).length;
      if (unusedCount < 10) {
        try {
          const gen = await generateWeeklyEducationTopics(25);
          totalUsd += gen.estimatedUsd;
        } catch {
          // non-fatal
        }
      }
    }

    const segmentHistory24h = await getRolling24hSegmentHistory();
    const segCounts = summarize24hSegments(segmentHistory24h);
    const eduTopics = await listEducationTopics();
    const nowMs = Date.now();

    // Prepare 3-4 edu candidates if eduPlanned > 0 (or as backup if news candidates run dry)
    const eduPoolSize = Math.max(eduPlanned + 2, 3);
    const availableEdu = eduTopics.filter((t) => isEducationTopicAvailable(t, nowMs));
    const shuffledEdu = [...availableEdu].sort(() => Math.random() - 0.5).slice(0, eduPoolSize);
    const eduCandidates: PlannedEduCandidate[] = shuffledEdu.map((topic, idx) => ({
      candidateId: `edu-${idx + 1}`,
      kind: 'edukasi',
      category: resolveEditorialCategory(topic.category),
      topic,
      targetAge: topic.targetAgeRanges[0] || pickLeastCovered(segCounts.ages, D3_AGE_SEGMENTS),
      targetProfession:
        topic.targetProfessions[0] || pickLeastCovered(segCounts.professions, D3_PROFESSIONS),
    }));

    // STEP 1: Grounded News Research (MAX 1 grounded call per run!)
    let newsCandidates: ResearchedNewsCandidate[] = [];
    if (newsPlanned > 0) {
      const research = await runStep1GroundedNewsResearch(recentTitles72h, discardedCandidates);
      groundedCallsCount = 1;
      searchQueryCount = research.searchQueryCount;
      candidatesFound += research.rawCandidatesFound;
      newsCandidates = research.candidates;
      totalInputTokens += research.inputTokens;
      totalOutputTokens += research.outputTokens;
      totalUsd += estimateCallUsd(
        ENGINE_RESEARCH_MODEL,
        research.inputTokens,
        research.outputTokens,
        1,
        0
      );
    }
    candidatesFound += eduCandidates.length;

    // STEP 2 & 3: 3 Calon Poll + Quality Gate >= 4.0
    const gate = await runStep2And3PollQualityGate(
      newsCandidates,
      eduCandidates,
      discardedCandidates
    );
    writerCallsCount += 1;
    totalInputTokens += gate.inputTokens;
    totalOutputTokens += gate.outputTokens;
    totalUsd += estimateCallUsd(ENGINE_WRITER_MODEL, gate.inputTokens, gate.outputTokens, 0, 0);

    // Pick top candidates up to totalPerRun honoring newsPlanned / eduPlanned
    const selected: ScoredTopicCandidate[] = [];
    const chosenNews = gate.passedNews.slice(0, newsPlanned);
    selected.push(...chosenNews);
    const remainingSlots = Math.max(0, totalPerRun - selected.length);
    const chosenEdu = gate.passedEdu.slice(0, Math.max(eduPlanned, remainingSlots));
    selected.push(...chosenEdu.slice(0, remainingSlots));

    // If still short and extra passing news exist, top up
    if (selected.length < totalPerRun) {
      const extraNews = gate.passedNews.slice(chosenNews.length, chosenNews.length + (totalPerRun - selected.length));
      selected.push(...extraNews);
    }

    // Assign diverse segments for chosen news items
    for (const sel of selected) {
      if (sel.kind === 'berita') {
        sel.targetAge = pickLeastCovered(segCounts.ages, D3_AGE_SEGMENTS);
        sel.targetProfession = pickLeastCovered(segCounts.professions, D3_PROFESSIONS);
      }
    }

    // Encourage cover diversity across a run (angka / ilustrasi / pertanyaan)
    const coverHints: ArticleCoverType[] = ['ilustrasi', 'pertanyaan', 'angka'];
    const newSegEntries: SegmentHistoryEntry[] = [];
    const usedEduTopicIds = new Set<string>();

    // STEP 4 & 5: Write + Cover + Auto Guard for each selected winner
    for (let idx = 0; idx < selected.length; idx += 1) {
      const sel = selected[idx];
      const slotIndex = idx + 1;
      const hint =
        sel.newsData && sel.newsData.angka_penting.length > 0 && idx % 2 === 1
          ? 'angka'
          : coverHints[idx % coverHints.length];

      try {
        const writeRes = await runStep4WriteContent(sel, hint);
        writerCallsCount += 1;
        totalInputTokens += writeRes.inputTokens;
        totalOutputTokens += writeRes.outputTokens;
        const callUsd = estimateCallUsd(
          ENGINE_WRITER_MODEL,
          writeRes.inputTokens,
          writeRes.outputTokens,
          0,
          0
        );
        totalUsd += callUsd;

        const w = writeRes.written;
        const articleId = `auto-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const nowIso = new Date().toISOString();

        // Final dedup check on generated title
        const dupTitle = recentTitles72h.find((t) => computeTitleSimilarity(w.judul, t) >= 0.8);
        if (dupTitle) {
          const reason = `Judul final duplikat >80% dengan "${dupTitle.slice(0, 50)}"`;
          discardedCandidates.push({
            title: w.judul,
            kind: sel.kind,
            category: w.kategori,
            pollScore: sel.bestPoll.scores.rataRata,
            reason,
          });
          items.push({
            slotIndex,
            kind: sel.kind,
            category: w.kategori,
            targetAge: sel.targetAge,
            targetProfession: sel.targetProfession,
            title: w.judul,
            pollType: sel.bestPoll.pollType,
            pollScore: sel.bestPoll.scores.rataRata,
            outcome: 'discarded',
            articleId: null,
            reasons: [reason],
          });
          continue;
        }

        // Source resolution
        const sources =
          sel.kind === 'berita' && sel.newsData
            ? sel.newsData.sumber
            : [{ name: 'Redaksi Kurioz', url: '' }];
        const primarySource = sources[0] ?? { name: 'Redaksi Kurioz', url: '' };
        const officialMediaName = normalizeOfficialMediaName(primarySource.name, primarySource.url);
        let sourceDomain = 'kurioz.id';
        if (primarySource.url) {
          try {
            sourceDomain = new URL(primarySource.url).hostname.replace(/^www\./i, '');
          } catch {
            sourceDomain = 'kurioz.id';
          }
        }

        // Programmatic fact check for berita
        const researchCorpus =
          sel.kind === 'berita' && sel.newsData
            ? [
                sel.newsData.judul_faktual,
                ...sel.newsData.poin_fakta,
                ...sel.newsData.angka_penting,
                ...sel.newsData.nama_penting,
              ].join('\n')
            : `${sel.eduData?.topic.title || ''} ${sel.eduData?.topic.angleHint || ''}`;

        let autoFactCheck: AutoFactCheckItem[] = [];
        if (sel.kind === 'berita') {
          autoFactCheck = runProgrammaticFactCheck(researchCorpus, {
            title: w.judul,
            intinya: w.intinya,
            carouselSlides: [
              {
                role: 'content',
                badge: 'Konteks',
                heading: w.slide2Heading,
                caption: w.slide2Body,
              },
              {
                role: 'content',
                badge: 'Dampak',
                heading: w.slide3Heading,
                caption: w.slide3Body,
                bullets: w.slide3Bullets,
              },
            ],
            paragraphs: w.paragraphs,
            whyImportant: w.kenapaPenting,
            poll: {
              question: sel.bestPoll.question,
              options: sel.bestPoll.options.map((opt, idx) => ({
                id: opt.id || `opt-${idx + 1}`,
                label: opt.label,
                initialVotes: 0,
              })),
            },
          });
        }

        // Bagian 4: Content-driven Cover
        let finalCoverType: ArticleCoverType = w.coverType;
        let coverImageUrl = '';
        let imageGenUsd = 0;

        const isSensitiveArticle =
          w.flagSensitif ||
          isSensitiveByRules(
            w.kategori,
            `${w.judul} ${w.intinya.join(' ')} ${w.paragraphs.join(' ')}`
          );

        if (finalCoverType === 'ilustrasi' && !isSensitiveArticle) {
          const genImg = await generateCustomIllustrationCover({
            articleId,
            title: w.judul,
            category: w.kategori,
            illustrationPrompt: w.coverIllustrationPrompt || w.judul,
          });
          if (genImg.ok && genImg.url) {
            coverImageUrl = genImg.url;
            imagesGeneratedCount += 1;
            imageGenUsd = IMAGE_GENERATION_USD;
            totalUsd += imageGenUsd;
          } else {
            // Automatic fallback to COVER PERTANYAAN if image generation fails (Bagian 4)
            finalCoverType = 'pertanyaan';
          }
        } else if (finalCoverType === 'ilustrasi' && isSensitiveArticle) {
          finalCoverType = 'pertanyaan';
        }

        const coverConfig: ArticleCoverConfig = {
          type: finalCoverType,
          ...(finalCoverType === 'angka'
            ? {
                statValue: w.coverStatValue,
                statContext: w.coverStatContext,
              }
            : {}),
          ...(finalCoverType === 'ilustrasi'
            ? {
                illustrationUrl: coverImageUrl,
                hookTitle: w.coverHookTitle || clampWords(w.judul, 8),
                illustrationPrompt: w.coverIllustrationPrompt,
              }
            : {}),
          ...(finalCoverType === 'pertanyaan'
            ? {
                questionText: sel.bestPoll.question,
                optionChips: sel.bestPoll.options.map((o) => o.label),
              }
            : {}),
          sourceLabel:
            sel.kind === 'berita'
              ? `Sumber: ${officialMediaName}`
              : 'Edukasi Kurioz',
        };

        // Build 3-slide carousel (Cover + Slide 2 + Slide 3)
        const rawSlides = [
          {
            role: 'cover' as const,
            badge: w.kategori,
            heading:
              finalCoverType === 'ilustrasi'
                ? w.coverHookTitle || clampWords(w.judul, 8)
                : clampWords(w.judul, 8),
            caption: '',
            sourceName: officialMediaName,
            creditLabel: coverConfig.sourceLabel,
            imageUrl: coverImageUrl,
          },
          {
            role: 'content' as const,
            slideType: isSensitiveArticle ? ('SENSITIVE_FACT' as const) : w.slide2Type,
            badge: SLIDE_BANK[isSensitiveArticle ? 'SENSITIVE_FACT' : w.slide2Type].label,
            heading: w.slide2Heading,
            caption: w.slide2Body,
          },
          {
            role: 'content' as const,
            slideType: w.slide3Type,
            badge: SLIDE_BANK[w.slide3Type].label,
            heading: w.slide3Heading,
            caption: w.slide3Bullets.length > 0 ? '' : w.slide3Body,
            ...(w.slide3Bullets.length > 0 ? { bullets: w.slide3Bullets } : {}),
          },
        ];

        const carouselSlides = buildArticleCarouselSlides({
          title: w.judul,
          imageUrl: coverImageUrl,
          category: mapEditorialCategoryToCoreCategory(w.kategori),
          editorialCategory: w.kategori,
          sourceName: officialMediaName,
          sourceUrl: primarySource.url,
          whyImportant: w.kenapaPenting,
          intinya: w.intinya,
          paragraphs: w.paragraphs,
          isSensitive: isSensitiveArticle,
          carouselSlides: rawSlides,
        });

        // Build final poll object
        const articlePoll: AdminArticlePoll = {
          question: sel.bestPoll.question,
          format: 'chips',
          kind: sel.bestPoll.pollType === 'MITOS_FAKTA' ? 'fact-quiz' : 'opinion',
          pollType: sel.bestPoll.pollType,
          ...(sel.bestPoll.correctOptionId ? { correctOptionId: sel.bestPoll.correctOptionId } : {}),
          ...(sel.bestPoll.explanation ? { explanation: sel.bestPoll.explanation } : {}),
          options: sel.bestPoll.options.map((o) => ({
            id: o.id,
            label: o.label,
            initialVotes: 0,
          })),
        };

        // STEP 5: Auto Guard decision (hold vs publish)
        const guardReasons: string[] = [];
        if (w.kategori === 'Politik & Kebijakan' || w.kategori === 'Hukum & Kriminal') {
          guardReasons.push(`Kategori "${w.kategori}" wajib review redaksi sebelum tayang.`);
        }
        if (isSensitiveArticle && guardReasons.length === 0) {
          guardReasons.push('Topik sensitif terdeteksi (flag_sensitif=true) — wajib review redaksi.');
        }

        const unverifiedNumbers = autoFactCheck.filter(
          (f) => f.kind === 'angka' && !f.foundInSource
        );
        if (sel.kind === 'berita' && unverifiedNumbers.length >= 2) {
          guardReasons.push(
            `Angka belum cocok persis dengan catatan riset: ${unverifiedNumbers
              .slice(0, 3)
              .map((u) => u.token)
              .join(', ')}`
          );
        }

        if (sel.kind === 'berita' && (!primarySource.url || isIntermediateAggregatorHost(primarySource.url))) {
          guardReasons.push('URL sumber asli tidak valid atau masih link perantara.');
        }

        const holdForReview = guardReasons.length > 0;
        const wordCount = w.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
        const readMinutes = Math.max(1, Math.min(4, Math.ceil(wordCount / 180)));

        const researchSummary: ArticleResearchSummary = {
          topicHeadline:
            sel.kind === 'berita' && sel.newsData
              ? sel.newsData.judul_faktual
              : sel.eduData?.topic.title || w.judul,
          publishedAtHint: sel.newsData?.tanggal_kejadian || wib.dateKey,
          factPoints:
            sel.kind === 'berita' && sel.newsData
              ? sel.newsData.poin_fakta
              : [sel.eduData?.topic.angleHint || 'Materi edukasi evergreen Kurioz'],
          keyNumbers: sel.newsData?.angka_penting ?? [],
          keyNames: sel.newsData?.nama_penting ?? [],
          sources: sel.kind === 'berita' ? sources : [],
        };

        const itemUsd = Number((callUsd + imageGenUsd).toFixed(6));
        const itemIdr = Math.round(itemUsd * budget.usdToIdrRate);

        const record: AdminArticleRecord = {
          id: articleId,
          sourceUrl: primarySource.url,
          normalizedUrl: primarySource.url || `kurioz://edukasi/${articleId}`,
          sourceDomain,
          sourceName: officialMediaName,
          sourceAuthor: sel.kind === 'berita' ? `Redaksi ${officialMediaName}` : 'Redaksi Edukasi Kurioz',
          sourcePublishedAt: sel.newsData?.tanggal_kejadian || wib.dateKey,
          originalTitle: researchSummary.topicHeadline,
          originalContent: researchCorpus,
          sourceImageUrl: null,
          urlVerifiedAt: sel.kind === 'berita' ? nowIso : null,
          urlVerifyStatus: sel.kind === 'berita' ? 200 : null,

          status: holdForReview ? 'pending_review' : 'published',
          pipelineStage: 'completed',
          pipelineProgress: 100,
          retryCount: 0,
          errorMessage: null,
          pipelineLogs: [
            {
              timestamp: nowIso,
              stage: 'completed',
              level: holdForReview ? 'warn' : 'info',
              message: holdForReview
                ? `Ditahan di Perlu Review (Skor Poll ${sel.bestPoll.scores.rataRata.toFixed(2)}): ${guardReasons.join(' | ')}`
                : `Terbit otomatis (Skor Poll ${sel.bestPoll.scores.rataRata.toFixed(2)}, Cover ${finalCoverType}, Tipe ${sel.bestPoll.pollType}).`,
            },
          ],

          title: w.judul,
          category: mapEditorialCategoryToCoreCategory(w.kategori),
          editorialCategory: w.kategori,
          tags: Array.from(new Set([w.kategori, ...w.tagMinat])).slice(0, 6),
          readMinutes,
          intinya: [w.intinya[0], w.intinya[1], ''],
          whyImportant: w.kenapaPenting,
          paragraphs: w.paragraphs,
          carouselSlides,
          contentKind: sel.kind === 'edukasi' ? 'explainer' : 'berita',
          curationLabel: 'Diringkas AI',

          sourceKind: 'auto_engine',
          contentType: sel.kind,
          targetUsia: w.targetUsia,
          targetProfesi: w.targetProfesi,
          tagMinat: w.tagMinat,
          sources: sel.kind === 'berita' ? sources : [],
          autoGuardReasons: guardReasons,
          autoRunId: runId,
          autoFactCheck,

          imageMode: 'ai_illustration',
          imageUrl: coverImageUrl,
          imageAlt: w.judul,
          imagePromptHint: w.coverIllustrationPrompt || '',

          cover: coverConfig,
          pollType: sel.bestPoll.pollType,
          pollScore: sel.bestPoll.scores.rataRata,
          pollCandidates: sel.pollCandidates,
          researchSummary,
          adminReviewed: false,
          adminReviewedBy: null,
          adminReviewedAt: null,
          isPollOfTheDay: false,

          poll: articlePoll,
          quiz: null,
          factGuard: autoFactCheck.map((fc, fIdx) => ({
            id: `fg-${fIdx + 1}`,
            kind: fc.kind,
            claimText: fc.token,
            sourceExcerpt: fc.foundInSource ? 'Cocok dengan catatan riset' : 'Perlu cek manual admin',
            verified: fc.foundInSource,
          })),

          isSensitive: isSensitiveArticle,
          aiDetectedSensitive: isSensitiveArticle,

          includeInStories: !holdForReview && sel.kind === 'berita',
          scheduledAt: null,
          publishedAt: holdForReview ? null : nowIso,
          rejectionReason: null,

          aiUsage: {
            promptTokens: writeRes.inputTokens,
            outputTokens: writeRes.outputTokens,
            totalTokens: writeRes.inputTokens + writeRes.outputTokens,
            estimatedUsd: itemUsd,
            estimatedIdr: itemIdr,
            callsCount: 1 + (coverImageUrl ? 1 : 0),
          },
          createdBy: actorEmail,
          updatedBy: actorEmail,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        await saveAdminArticle(record);
        if (!holdForReview) {
          await ensureStatsEntry(record);
        }

        recentTitles72h.push(w.judul);
        if (sel.eduData?.topic.id) {
          usedEduTopicIds.add(sel.eduData.topic.id);
        }
        newSegEntries.push({
          timestamp: nowIso,
          age: sel.targetAge,
          profession: sel.targetProfession,
          category: w.kategori,
        });

        items.push({
          slotIndex,
          kind: sel.kind,
          category: w.kategori,
          targetAge: sel.targetAge,
          targetProfession: sel.targetProfession,
          title: w.judul,
          pollType: sel.bestPoll.pollType,
          pollScore: sel.bestPoll.scores.rataRata,
          coverType: finalCoverType,
          outcome: holdForReview ? 'review' : 'published',
          articleId: record.id,
          reasons: guardReasons,
        });
      } catch (itemErr) {
        const errInfo = classifyGeminiError(itemErr);
        const msg = errInfo.isQuota
          ? errInfo.friendlyMessage
          : itemErr instanceof Error
            ? itemErr.message
            : 'Gagal menulis konten.';
        items.push({
          slotIndex,
          kind: sel.kind,
          category: sel.category,
          targetAge: sel.targetAge,
          targetProfession: sel.targetProfession,
          title: sel.newsData?.judul_faktual || sel.eduData?.topic.title || 'Konten',
          pollType: sel.bestPoll.pollType,
          pollScore: sel.bestPoll.scores.rataRata,
          outcome: 'failed',
          articleId: null,
          reasons: [msg],
        });
      }
    }

    // Mark used education topics so they don't repeat for 60 days
    if (usedEduTopicIds.size > 0) {
      const updatedTopics = eduTopics.map((t) =>
        usedEduTopicIds.has(t.id) ? { ...t, lastUsedAt: new Date().toISOString() } : t
      );
      await saveEducationTopics(updatedTopics);
    }

    // Update rolling 24h segment history
    if (newSegEntries.length > 0) {
      await saveAdminKvSetting(
        KV_SEGMENT_HISTORY_KEY,
        [...segmentHistory24h, ...newSegEntries].slice(-300)
      );
    }

    // Ensure today has a Poll Hari Ini if none set yet
    const currentPotd = await getPollOfTheDay();
    if (!currentPotd || currentPotd.dateWib !== wib.dateKey) {
      const publishedInRun = items.some((i) => i.outcome === 'published');
      if (publishedInRun) {
        await selectOrCreatePollOfTheDay('auto_06wib', actorEmail);
      }
    }
  } catch (err) {
    const errInfo = classifyGeminiError(err);
    fatalError = errInfo.isQuota
      ? errInfo.friendlyMessage
      : err instanceof Error
        ? err.message
        : 'Terjadi kesalahan saat menjalankan Mesin Konten.';
  } finally {
    isEngineRunning = false;
  }

  const budget = await getBudgetSettings();
  const estimatedIdr = Math.round(totalUsd * budget.usdToIdrRate);
  const publishedCount = items.filter((i) => i.outcome === 'published').length;
  const reviewCount = items.filter((i) => i.outcome === 'review').length;
  const failedCount = items.filter((i) => i.outcome === 'failed').length;
  const createdCount = publishedCount + reviewCount;

  const runLog: AutoContentEngineRunLog = {
    id: runId,
    trigger,
    actorEmail,
    startedAt,
    finishedAt: new Date().toISOString(),
    wibHour: wib.hour,
    wibLabel: wib.label,
    slotsPlanned: newsPlanned + eduPlanned,
    newsPlanned,
    eduPlanned,
    candidatesFound,
    discardedCandidates,
    createdCount,
    publishedCount,
    reviewCount,
    discardedCount: discardedCandidates.length,
    failedCount,
    groundedCallsCount,
    searchQueryCount,
    writerCallsCount,
    imagesGeneratedCount,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    estimatedUsd: Number(totalUsd.toFixed(6)),
    estimatedIdr,
    error: fatalError,
    items,
  };

  const prevRuns = await getAdminKvSetting<AutoContentEngineRunLog[]>(KV_RUNS_KEY, []);
  await saveAdminKvSetting(KV_RUNS_KEY, [runLog, ...(Array.isArray(prevRuns) ? prevRuns : [])].slice(0, 120));

  await appendAuditLog({
    articleId: null,
    articleTitle: `Mesin Konten Poll-First (${wib.label})`,
    actorEmail,
    actorRole: 'super_admin',
    action: 'AUTO_CONTENT_ENGINE_RUN',
    summary: `Kandidat: ${candidatesFound} · Dibuang: ${discardedCandidates.length} · Terbit: ${publishedCount} · Review: ${reviewCount} · Gambar: ${imagesGeneratedCount} · Estimasi Rp${estimatedIdr.toLocaleString('id-ID')}`,
  });

  return runLog;
}

// ================= MONTHLY COST & OVERVIEW =================

export async function getMonthlyCostSummary(
  runs?: AutoContentEngineRunLog[],
  config?: AutoContentEngineConfig
): Promise<AutoContentMonthlyCostSummary> {
  const wib = getWibDateParts();
  const cfg = config ?? (await getAutoContentEngineConfig());
  const allRuns =
    runs ?? (await getAdminKvSetting<AutoContentEngineRunLog[]>(KV_RUNS_KEY, []));
  const monthRuns = (Array.isArray(allRuns) ? allRuns : []).filter((r) => {
    const ts = Date.parse(r.startedAt || '');
    if (!Number.isFinite(ts)) return false;
    return getWibDateParts(new Date(ts)).monthKey === wib.monthKey;
  });

  const currentMonthUsd = monthRuns.reduce((s, r) => s + (r.estimatedUsd || 0), 0);
  const currentMonthIdr = monthRuns.reduce((s, r) => s + (r.estimatedIdr || 0), 0);
  const totalCreated = monthRuns.reduce((s, r) => s + (r.createdCount || 0), 0);
  const totalPublished = monthRuns.reduce((s, r) => s + (r.publishedCount || 0), 0);
  const totalReview = monthRuns.reduce((s, r) => s + (r.reviewCount || 0), 0);
  const totalDiscarded = monthRuns.reduce((s, r) => s + (r.discardedCount || 0), 0);
  const totalSearchQueries = monthRuns.reduce((s, r) => s + (r.searchQueryCount || 0), 0);
  const totalImagesGenerated = monthRuns.reduce((s, r) => s + (r.imagesGeneratedCount || 0), 0);

  const scale = wib.daysInMonth / Math.max(1, wib.elapsedDaysFraction);
  const projectedMonthUsd = Number((currentMonthUsd * scale).toFixed(4));
  const projectedMonthIdr = Math.round(currentMonthIdr * scale);

  return {
    monthKey: wib.monthKey,
    runsCount: monthRuns.length,
    totalCreated,
    totalPublished,
    totalReview,
    totalDiscarded,
    totalSearchQueries,
    totalImagesGenerated,
    currentMonthUsd: Number(currentMonthUsd.toFixed(4)),
    currentMonthIdr: Math.round(currentMonthIdr),
    projectedMonthUsd,
    projectedMonthIdr,
    budgetWarnIdr: cfg.monthlyBudgetWarnIdr,
    exceedsBudgetWarning:
      currentMonthIdr > cfg.monthlyBudgetWarnIdr ||
      projectedMonthIdr > cfg.monthlyBudgetWarnIdr,
  };
}

export async function getAutoContentEngineOverview(): Promise<AutoContentEngineOverviewResponse> {
  const [config, runsRaw, allArticles, eduTopics, segHistory, pollOfTheDay] = await Promise.all([
    getAutoContentEngineConfig(),
    getAdminKvSetting<AutoContentEngineRunLog[]>(KV_RUNS_KEY, []),
    listAdminArticles(),
    listEducationTopics(),
    getRolling24hSegmentHistory(),
    getPollOfTheDay(),
  ]);

  const recentRuns = Array.isArray(runsRaw) ? runsRaw.slice(0, 40) : [];
  const monthlyCost = await getMonthlyCostSummary(recentRuns, config);
  const { activeUsers7d, weights: categoryWeights } = getActiveReaderInterestWeights7d();
  const wib = getWibDateParts();

  const reviewQueue = allArticles
    .filter((a) => a.status === 'pending_review' || a.status === 'needs_check')
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    config,
    isRunning: isEngineRunning,
    schedulerSecretConfigured: Boolean(process.env.CLOUD_SCHEDULER_SECRET?.trim()),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    currentWibHour: wib.hour,
    activeUsers7d,
    categoryWeights,
    pollOfTheDay,
    monthlyCost,
    recentRuns,
    reviewQueue,
    educationTopics: eduTopics,
    segmentCoverage24h: summarize24hSegments(segHistory),
  };
}

// ================= IN-PROCESS WIB SCHEDULER (06.00 POLL HARI INI & 07.00–21.00 RUN) =================

export function startAutoContentScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    void (async () => {
      try {
        if (isEngineRunning) return;
        const cfg = await getAutoContentEngineConfig();
        if (cfg.paused) return;
        if (!process.env.GEMINI_API_KEY?.trim()) return;

        const wib = getWibDateParts();

        // 06.00 WIB: Pilih / buat Poll Hari Ini (1x sehari)
        if (
          wib.hour === cfg.pollOfDayHourWib &&
          wib.minute >= 0 &&
          wib.minute <= 10 &&
          lastPollOfDayWibDateKey !== wib.dateKey
        ) {
          lastPollOfDayWibDateKey = wib.dateKey;
          console.log(`[AutoContentEngine] 06.00 WIB Poll Hari Ini trigger (${wib.label})...`);
          await selectOrCreatePollOfTheDay('auto_06wib', 'scheduler@kurioz.id');
          return;
        }

        // 07.00 - 21.00 WIB menit ke-05: 2 konten per run
        if (
          wib.hour >= cfg.daytimeStartWib &&
          wib.hour <= cfg.daytimeEndWib &&
          wib.minute === 5 &&
          lastScheduledWibHourKey !== wib.hourKey
        ) {
          lastScheduledWibHourKey = wib.hourKey;
          console.log(`[AutoContentEngine] Hourly poll-first run triggered at ${wib.label}...`);
          await runAutoContentEngineCycle('scheduler', 'scheduler@kurioz.id');
        }
      } catch (err) {
        console.warn(
          '[AutoContentEngine] Scheduled run skipped:',
          err instanceof Error ? err.message : err
        );
      }
    })();
  }, 30_000);
  schedulerTimer.unref();
}

export function stopAutoContentScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
