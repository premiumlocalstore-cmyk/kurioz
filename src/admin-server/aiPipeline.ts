import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdminArticlePoll,
  AdminArticleQuiz,
  AdminCarouselSlide,
  AdminImageSlideLayout,
  AutoFactCheckItem,
  ClusterAiFlags,
  ClusterScoreBreakdown,
  CoreCategoryId,
  ExtractedCoreFacts,
  ExtractedSlideText,
  FactGuardItem,
  SourcingCategoryId,
  SourcingRejectionFeedback,
  TokenCostRecord,
} from './types.ts';
import {
  buildArticleCarouselSlides,
  clampWords,
  getDefaultSlideTypesForArticle,
  isEntertainmentArticle,
  isPoliticsArticle,
  resolveSlideTypeFromLabel,
  SLIDE_BANK,
  stripEmojiChars,
  type SlideBankTypeCode,
} from '../lib/carouselSlides.ts';
import {
  EDITORIAL_CATEGORIES,
  getFixedCategoryIllustration,
  isFactsOnlyCategory,
  isValidEditorialCategory,
  mapEditorialCategoryToCoreCategory,
  normalizeInstagramHandle,
  resolveEditorialCategory,
  type EditorialCategory,
} from '../lib/categoryIllustrations.ts';

// Transparent Gemini pricing estimates (USD per 1M tokens)
const MODEL_PRICING_USD_PER_MILLION: Record<string, { input: number; output: number }> = {
  'gemini-4-hydrogen': { input: 0.15, output: 0.6 },
  'gemini-3.1-flash-lite': { input: 0.075, output: 0.3 },
};
const DEFAULT_USD_TO_IDR = 16200;

export const REWRITE_MODEL = 'gemini-4-hydrogen';
export const LIGHTWEIGHT_MODEL = 'gemini-3.1-flash-lite';

export interface GeminiQuotaErrorInfo {
  isQuota: boolean;
  retryDelaySeconds: number | null;
  friendlyMessage: string;
}

export function isGeminiQuotaError(err: unknown): GeminiQuotaErrorInfo {
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');
  const lower = rawMsg.toLowerCase();
  const isQuota =
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('quota exceeded') ||
    lower.includes('"code":429') ||
    lower.includes('429');

  if (!isQuota) {
    return { isQuota: false, retryDelaySeconds: null, friendlyMessage: rawMsg };
  }

  let retryDelaySeconds: number | null = null;
  const secMatch = rawMsg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (secMatch) {
    retryDelaySeconds = Math.max(60, Number(secMatch[1]));
  } else {
    const hmsMatch = rawMsg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
    if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
      const h = Number(hmsMatch[1] || 0);
      const m = Number(hmsMatch[2] || 0);
      const s = Math.ceil(Number(hmsMatch[3] || 0));
      const total = h * 3600 + m * 60 + s;
      if (total > 0) retryDelaySeconds = total;
    }
  }

  const waitLabel = retryDelaySeconds
    ? retryDelaySeconds >= 3600
      ? `${Math.floor(retryDelaySeconds / 3600)} jam ${Math.ceil((retryDelaySeconds % 3600) / 60)} menit`
      : `${Math.ceil(retryDelaySeconds / 60)} menit`
    : 'beberapa saat';

  return {
    isQuota: true,
    retryDelaySeconds,
    friendlyMessage: `Kuota Gemini API sementara tercapai (429 RESOURCE_EXHAUSTED). Sistem menjeda otomatis selama ~${waitLabel}, atau aktifkan API key Paid Tier di Settings > Secrets.`,
  };
}

export interface GeminiErrorClassification {
  isQuota: boolean;
  isTransient: boolean;
  isHighDemand: boolean;
  retryDelaySeconds: number | null;
  friendlyMessage: string;
}

export function classifyGeminiError(err: unknown): GeminiErrorClassification {
  const quotaInfo = isGeminiQuotaError(err);
  if (quotaInfo.isQuota) {
    return {
      isQuota: true,
      isTransient: false,
      isHighDemand: false,
      retryDelaySeconds: quotaInfo.retryDelaySeconds,
      friendlyMessage: quotaInfo.friendlyMessage,
    };
  }

  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err ?? '');
  const lower = rawMsg.toLowerCase();

  const isHighDemand =
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded');

  if (isHighDemand) {
    return {
      isQuota: false,
      isTransient: true,
      isHighDemand: true,
      retryDelaySeconds: 15,
      friendlyMessage:
        'Server Gemini API sedang mengalami lonjakan trafik sementara (503 UNAVAILABLE). Silakan klik "Nilai Ulang AI" beberapa saat lagi.',
    };
  }

  const isTransientNetwork =
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('504') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('internal') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('socket hang up');

  if (isTransientNetwork) {
    return {
      isQuota: false,
      isTransient: true,
      isHighDemand: false,
      retryDelaySeconds: 10,
      friendlyMessage:
        'Koneksi ke layanan Gemini API mengalami gangguan sementara. Silakan coba lagi sebentar lagi.',
    };
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('"code":403')
  ) {
    return {
      isQuota: false,
      isTransient: false,
      isHighDemand: false,
      retryDelaySeconds: null,
      friendlyMessage:
        'API key Gemini tidak valid atau tidak memiliki izin akses. Periksa pengaturan GEMINI_API_KEY di server.',
    };
  }

  // Extract clean message if rawMsg is a JSON error payload from SDK
  let cleaned = rawMsg.trim();
  const jsonStart = cleaned.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(cleaned.slice(jsonStart)) as {
        error?: { message?: string; code?: number; status?: string };
      };
      if (parsed?.error?.message) {
        const codePart = parsed.error.code ? ` (${parsed.error.code})` : '';
        cleaned = `${parsed.error.message}${codePart}`;
      }
    } catch {
      // Keep original trimmed string if not valid JSON
    }
  }

  return {
    isQuota: false,
    isTransient: false,
    isHighDemand: false,
    retryDelaySeconds: null,
    friendlyMessage: cleaned.slice(0, 240) || 'Gagal memproses permintaan ke Gemini API.',
  };
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type GenerateContentParams = Parameters<GoogleGenAI['models']['generateContent']>[0];
type GenerateContentResult = Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>;

/**
 * Calls ai.models.generateContent with exponential backoff retry on transient
 * 503 UNAVAILABLE / 5xx / network errors, and automatically falls back between
 * gemini-3.1-flash-lite and gemini-4-hydrogen (safely adjusting ThinkingLevel
 * because ThinkingLevel.MINIMAL is only supported on gemini-3.1-flash-lite).
 */
async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: GenerateContentParams,
  options?: { maxRetriesPerModel?: number; allowModelFallback?: boolean }
): Promise<{ response: GenerateContentResult; modelUsed: string }> {
  const primaryModel = String(params.model || LIGHTWEIGHT_MODEL);
  const maxRetries = options?.maxRetriesPerModel ?? 2;
  const allowFallback = options?.allowModelFallback !== false;

  const fallbackModel =
    primaryModel === LIGHTWEIGHT_MODEL
      ? REWRITE_MODEL
      : primaryModel === REWRITE_MODEL
        ? LIGHTWEIGHT_MODEL
        : null;

  const modelOrder =
    allowFallback && fallbackModel ? [primaryModel, fallbackModel] : [primaryModel];

  let lastErr: unknown;

  for (let mIdx = 0; mIdx < modelOrder.length; mIdx += 1) {
    const model = modelOrder[mIdx];
    const baseConfig = params.config ? { ...params.config } : undefined;
    if (
      model === REWRITE_MODEL &&
      baseConfig?.thinkingConfig?.thinkingLevel === ThinkingLevel.MINIMAL
    ) {
      // gemini-4-hydrogen rejects ThinkingLevel.MINIMAL (HTTP 400); upgrade to LOW
      baseConfig.thinkingConfig = {
        ...baseConfig.thinkingConfig,
        thinkingLevel: ThinkingLevel.LOW,
      };
    }

    const attempts = mIdx === 0 ? maxRetries + 1 : 2;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          ...params,
          model,
          config: baseConfig,
        });
        return { response, modelUsed: model };
      } catch (err) {
        lastErr = err;
        const info = classifyGeminiError(err);

        // Never hammer Gemini on 429 quota or non-transient 4xx errors
        if (info.isQuota || !info.isTransient) {
          throw err;
        }

        const hasMoreAttemptsOnModel = attempt < attempts - 1;
        if (hasMoreAttemptsOnModel) {
          const jitter = Math.floor(Math.random() * 350);
          const delayMs = 950 * Math.pow(2, attempt) + jitter;
          await sleepMs(delayMs);
        }
      }
    }
  }

  throw lastErr;
}

const VALID_CATEGORIES: CoreCategoryId[] = [
  'Teknologi',
  'Keuangan',
  'Kesehatan',
  'Sains',
  'Gaya Hidup',
];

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

export function computeUsageCost(
  usageMetadata: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number } | undefined,
  usdToIdr = DEFAULT_USD_TO_IDR,
  model: string = REWRITE_MODEL
): TokenCostRecord {
  const pricing = MODEL_PRICING_USD_PER_MILLION[model] ?? MODEL_PRICING_USD_PER_MILLION[REWRITE_MODEL];
  const promptTokens = usageMetadata?.promptTokenCount ?? 0;
  const outputTokens = usageMetadata?.candidatesTokenCount ?? 0;
  const totalTokens = usageMetadata?.totalTokenCount ?? promptTokens + outputTokens;
  const estimatedUsd = Number(
    ((promptTokens / 1_000_000) * pricing.input +
      (outputTokens / 1_000_000) * pricing.output).toFixed(6)
  );
  const estimatedIdr = Math.max(1, Math.round(estimatedUsd * usdToIdr));
  return {
    promptTokens,
    outputTokens,
    totalTokens,
    estimatedUsd,
    estimatedIdr,
    callsCount: 1,
  };
}

export function mergeTokenUsage(a: TokenCostRecord, b: TokenCostRecord): TokenCostRecord {
  const estimatedUsd = Number((a.estimatedUsd + b.estimatedUsd).toFixed(6));
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    estimatedUsd,
    estimatedIdr: a.estimatedIdr + b.estimatedIdr,
    callsCount: a.callsCount + b.callsCount,
  };
}

export interface FullRewriteOutput {
  title: string;
  category: CoreCategoryId;
  tags: string[];
  readMinutes: number;
  intinya: [string, string, string];
  whyImportant: string;
  paragraphs: string[];
  carouselSlides: AdminCarouselSlide[];
  contentKind: 'berita' | 'explainer';
  isSensitive: boolean;
  poll: AdminArticlePoll;
  quiz: AdminArticleQuiz;
  factGuard: FactGuardItem[];
  imagePromptHint: string;
  imageAlt: string;
  usage: TokenCostRecord;
}

export async function runAiRewriteAndFactGuard(input: {
  originalTitle: string;
  originalContent: string;
  mediaName: string;
  preferredCategory?: CoreCategoryId;
  usdToIdr?: number;
}): Promise<FullRewriteOutput> {
  const ai = getGeminiClient();

  const categoryInstruction = input.preferredCategory
    ? `Gunakan kategori: "${input.preferredCategory}".`
    : `Pilih satu kategori paling tepat dari: Teknologi, Keuangan, Kesehatan, Sains, Gaya Hidup.`;

  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: REWRITE_MODEL,
    contents: [
      `Media sumber: ${input.mediaName}`,
      `Judul asli: ${input.originalTitle}`,
      categoryInstruction,
      `Teks artikel sumber:\n${input.originalContent.slice(0, 10000)}`,
    ].join('\n\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Kamu adalah editor redaksi senior di platform berita Indonesia "Kurioz" untuk pembaca usia 18–40 tahun. Tulis ulang artikel sumber secara TRANSFORMATIF (bukan menyalin kalimat sumber) dengan prinsip wajib: (1) Bahasa Indonesia sederhana setara anak SMP; (2) Kalimat pendek maksimal 20 kata, satu ide per paragraf; (3) Hindari jargon, jika istilah teknis harus dipakai jelaskan dalam satu kalimat sederhana; (4) Nada santai, akurat, netral, tanpa clickbait; (5) Judul baru maksimal 12 kata; (6) "Intinya" tepat 3 poin bullet ringkas, WAJIB maksimal 90 karakter per bullet (kalimat utuh, tanpa elipsis); (7) "Kenapa ini penting buat kamu?" tepat 1 kalimat dampak konkret untuk keseharian pembaca; (8) Deteksi apakah berita termasuk SENSITIF (bencana alam, duka, kematian, kriminal, korban jiwa, kecelakaan maut, konflik bersenjata) -> set isSensitive=true; (9) WAJIB buat 1 poll ringkas yang netral, tidak menggiring, opsi berimbang, dan DILARANG KERAS menanyakan pilihan partai/kandidat politik atau hal bermuatan SARA: pertanyaan maksimal 10 kata (muat 2 baris utuh). Jika isSensitive=false, buat 2–3 opsi sangat pendek dan seimbang WAJIB maksimal 12 karakter per opsi (misal "Setuju / Ragu / Tidak" atau "Sering / Kadang / Jarang"), atau gunakan format "emoji" (3 pilihan skala perasaan dengan emoji seperti 😟 / 😐 / 🙂 dan label maks 12 karakter). Jika isSensitive=true, WAJIB ganti poll opini dengan "Apakah info ini membantu?" opsi ["Ya", "Tidak"] (pollKind="helpful") atau kuis fakta netral 2 pilihan maks 12 karakter (pollKind="fact-quiz"); (10) Buat 1 kuis pemahaman 1 soal (3 opsi); (11) Fact Guard: ekstrak 3–6 item penting (angka, nama tokoh/lembaga, kutipan langsung, atau klaim utama) yang wajib dicek manual oleh editor beserta cuplikan aslinya dari teks sumber; (12) Slide Isi Carousel (carouselTextSlides): BANK SLIDE A=Kenapa terjadi, B=Dampak ke kamu, C=Yang bisa kamu lakukan, D=Fakta seru, E=Konteks, F=Momen kunci, G=Angka penting, H=Apa selanjutnya, I=Dua sisi, J=Istilah penting, K=Cara kerjanya, L=Perbandingan. Kombinasi default: Ekonomi/Keuangan=A,B,C; Hiburan=D,E,H; Olahraga=F,G,H; Politik/Kebijakan=J,I,B; Teknologi=K,L,C; Kesehatan=A,B,C; Sains=D,K,G. Jika isSensitive=false buat TEPAT 3 slide isi; jika isSensitive=true buat TEPAT 1 slide dengan slideType="SENSITIVE_FACT" TANPA emoji/ikon. ATURAN WAJIB SLIDE ISI: (a) heading maksimal 8 kata; (b) isi maksimal 25 kata di caption ATAU maksimal 3 poin pendek di bullets; (c) DILARANG mengulang kalimat yang sama dengan bullet Intinya; (d) semua angka, nama, dan kutipan WAJIB dari artikel sumber—jika data tipe tertentu tidak ada di sumber, ganti dengan kode bank lain A–L yang datanya tersedia; (e) berita politik WAJIB netral, slide Dua sisi (I) berimbang, tanpa kata sifat menghakimi; (f) berita hiburan hanya fakta terkonfirmasi, tanpa gosip kehidupan pribadi; (g) DILARANG memasukkan slide poll atau maskot.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Judul baru berbahasa Indonesia, maksimal 12 kata, jelas dan tanpa clickbait.',
          },
          category: {
            type: Type.STRING,
            description: 'Salah satu dari: Teknologi, Keuangan, Kesehatan, Sains, Gaya Hidup.',
          },
          tags: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 sampai 5 tag minat dalam huruf kecil (misal: teknologi, keuangan, kesehatan, parenting, olahraga, hiburan, sains, gaya-hidup, ai, umkm).',
          },
          contentKind: {
            type: Type.STRING,
            description: 'berita untuk laporan peristiwa faktual, atau explainer untuk panduan/penjelasan konsep.',
          },
          isSensitive: {
            type: Type.BOOLEAN,
            description: 'true jika berita membahas bencana, duka, kriminal, korban jiwa, tragedi, atau kekerasan; selain itu false.',
          },
          intinya: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tepat 3 poin bullet ringkas yang langsung menjawab inti berita.',
          },
          whyImportant: {
            type: Type.STRING,
            description: 'Tepat 1 kalimat konkret menjelaskan kenapa berita ini penting bagi keseharian pembaca Indonesia.',
          },
          paragraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4 sampai 6 paragraf pendek (1 ide per paragraf, kalimat maksimal 20 kata, bahasa sederhana setara SMP).',
          },
          pollQuestion: {
            type: Type.STRING,
            description: 'Pertanyaan poll 1 baris maksimal 8–10 kata, netral dan tidak memihak. Jika isSensitive=true gunakan "Apakah info ini membantu?" atau pertanyaan kuis fakta netral.',
          },
          pollFormat: {
            type: Type.STRING,
            description: 'chips (default, 2-3 opsi 1-2 kata) atau emoji (3 skala perasaan jika relevan dan tidak sensitif).',
          },
          pollKind: {
            type: Type.STRING,
            description: 'opinion (berita normal), helpful (berita sensitif: Ya/Tidak), atau fact-quiz (berita sensitif: 2 opsi fakta).',
          },
          pollOptions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 sampai 3 pilihan jawaban sangat singkat (maks 1–2 kata tiap opsi, misal: Setuju, Ragu, Tidak; atau Ya, Tidak untuk berita sensitif).',
          },
          pollEmojis: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Opsional: 3 emoji skala perasaan (misal: ["😟", "😐", "🙂"]) jika pollFormat="emoji".',
          },
          quizQuestion: { type: Type.STRING },
          quizOptions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tepat 3 opsi jawaban untuk kuis pemahaman.',
          },
          quizCorrectIndex: {
            type: Type.INTEGER,
            description: 'Indeks 0, 1, atau 2 untuk jawaban kuis yang benar.',
          },
          quizExplanation: {
            type: Type.STRING,
            description: 'Penjelasan singkat 1 kalimat kenapa jawaban tersebut benar.',
          },
          factGuard: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                kind: {
                  type: Type.STRING,
                  description: 'Salah satu dari: angka, nama, kutipan, klaim.',
                },
                claimText: {
                  type: Type.STRING,
                  description: 'Fakta/angka/nama/kutipan yang ditulis di hasil AI.',
                },
                sourceExcerpt: {
                  type: Type.STRING,
                  description: 'Cuplikan pendek dari artikel asli untuk memverifikasi item tersebut.',
                },
              },
              required: ['kind', 'claimText', 'sourceExcerpt'],
            },
            description: '3 sampai 6 penanda fakta (angka, nama, kutipan, klaim) yang perlu diverifikasi editor.',
          },
          imagePromptHint: {
            type: Type.STRING,
            description: 'Deskripsi singkat 1 kalimat objek/simbol editorial abstrak yang mewakili topik (tanpa wajah tokoh nyata).',
          },
          imageAlt: {
            type: Type.STRING,
            description: 'Teks alt aksesibilitas berbahasa Indonesia untuk ilustrasi berita.',
          },
          carouselTextSlides: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                slideType: {
                  type: Type.STRING,
                  description: 'Kode Bank Slide: A, B, C, D, E, F, G, H, I, J, K, L, atau SENSITIVE_FACT (jika isSensitive=true).',
                },
                heading: {
                  type: Type.STRING,
                  description: 'Judul singkat slide maksimal 8 kata, tidak mengulang bullet Intinya.',
                },
                caption: {
                  type: Type.STRING,
                  description: 'Isi ringkas maksimal 25 kata (atau kosongkan jika memakai bullets). Tidak mengulang kalimat bullet Intinya.',
                },
                bullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Opsional: maksimal 3 poin sangat pendek (masing-masing maks 8 kata) sebagai pengganti caption paragraf.',
                },
              },
              required: ['slideType', 'heading', 'caption'],
            },
            description: 'Tepat 3 slide isi untuk berita normal (Slide 2–4) sesuai Bank Slide A–L, atau tepat 1 slide SENSITIVE_FACT untuk berita sensitif.',
          },
        },
        required: [
          'title',
          'category',
          'tags',
          'contentKind',
          'isSensitive',
          'intinya',
          'whyImportant',
          'paragraphs',
          'carouselTextSlides',
          'pollQuestion',
          'pollFormat',
          'pollKind',
          'pollOptions',
          'quizQuestion',
          'quizOptions',
          'quizCorrectIndex',
          'quizExplanation',
          'factGuard',
          'imagePromptHint',
          'imageAlt',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Model AI tidak mengembalikan hasil penulisan ulang.');
  }

  const parsed = JSON.parse(rawText) as {
    title: string;
    category: string;
    tags: string[];
    contentKind: string;
    isSensitive?: boolean;
    intinya: string[];
    whyImportant: string;
    paragraphs: string[];
    pollQuestion: string;
    pollFormat?: string;
    pollKind?: string;
    pollOptions: string[];
    pollEmojis?: string[];
    quizQuestion: string;
    quizOptions: string[];
    quizCorrectIndex: number;
    quizExplanation: string;
    factGuard: Array<{ kind: string; claimText: string; sourceExcerpt: string }>;
    imagePromptHint: string;
    imageAlt: string;
    carouselTextSlides?: Array<{
      slideType?: string;
      topicLabel?: string;
      heading: string;
      caption: string;
      bullets?: string[];
    }>;
  };

  const category: CoreCategoryId = input.preferredCategory
    ? input.preferredCategory
    : VALID_CATEGORIES.includes(parsed.category as CoreCategoryId)
      ? (parsed.category as CoreCategoryId)
      : 'Teknologi';

  const clampWordBoundaryNoEllipsis = (raw: string, maxLen: number): string => {
    const clean = raw.replace(/\s+/g, ' ').replace(/[…]+$/g, '').trim();
    if (clean.length <= maxLen) return clean;
    const cut = clean.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(' ');
    const trimmed = (lastSpace > maxLen * 0.45 ? cut.slice(0, lastSpace) : cut)
      .replace(/[,;:\-–—]+$/g, '')
      .trim();
    return trimmed || clean.slice(0, maxLen).trim();
  };

  const intinyaArr = Array.isArray(parsed.intinya)
    ? parsed.intinya.filter(Boolean).map((item) => clampWordBoundaryNoEllipsis(String(item), 90))
    : [];
  const intinya: [string, string, string] = [
    intinyaArr[0] || 'Poin ringkasan utama sedang disiapkan editor.',
    intinyaArr[1] || 'Perubahan ini berdampak langsung pada pembaca harian.',
    intinyaArr[2] || 'Simak detail lengkapnya dari sumber terverifikasi.',
  ];

  const paragraphs = Array.isArray(parsed.paragraphs) && parsed.paragraphs.length > 0
    ? parsed.paragraphs.filter(Boolean)
    : [parsed.whyImportant || input.originalTitle];

  const totalWords = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.min(6, Math.ceil(totalWords / 145)));

  const isSensitive = Boolean(parsed.isSensitive);
  let poll: AdminArticlePoll;

  if (isSensitive) {
    const rawOpts = (Array.isArray(parsed.pollOptions) ? parsed.pollOptions : [])
      .map((s) => clampWordBoundaryNoEllipsis(String(s), 12))
      .filter(Boolean);
    if (parsed.pollKind === 'fact-quiz' && rawOpts.length >= 2 && parsed.pollQuestion?.trim()) {
      poll = {
        question: parsed.pollQuestion.trim(),
        format: 'chips',
        kind: 'fact-quiz',
        options: [
          { id: 'opt-a', label: rawOpts[0], initialVotes: 0 },
          { id: 'opt-b', label: rawOpts[1], initialVotes: 0 },
        ],
      };
    } else {
      poll = {
        question: 'Apakah info ini membantu?',
        format: 'chips',
        kind: 'helpful',
        options: [
          { id: 'yes', label: 'Ya', initialVotes: 0 },
          { id: 'no', label: 'Tidak', initialVotes: 0 },
        ],
      };
    }
  } else {
    const isEmoji = parsed.pollFormat === 'emoji';
    const rawOpts = (Array.isArray(parsed.pollOptions) ? parsed.pollOptions : [])
      .map((s) => clampWordBoundaryNoEllipsis(String(s), 12))
      .filter(Boolean)
      .slice(0, isEmoji ? 5 : 3);
    while (rawOpts.length < 3) {
      rawOpts.push(rawOpts.length === 0 ? 'Setuju' : rawOpts.length === 1 ? 'Ragu' : 'Tidak');
    }
    const defaultEmojis = ['😟', '😐', '🙂', '😊', '🤩'];
    const rawEmojis = Array.isArray(parsed.pollEmojis) ? parsed.pollEmojis : [];

    poll = {
      question: String(parsed.pollQuestion || 'Bagaimana pandanganmu soal kabar ini?').trim(),
      format: isEmoji ? 'emoji' : 'chips',
      kind: 'opinion',
      options: rawOpts.map((label, idx) => ({
        id: `opt-${String.fromCharCode(97 + idx)}`,
        label,
        ...(isEmoji ? { emoji: rawEmojis[idx] || defaultEmojis[idx] || '🙂' } : {}),
        initialVotes: 0,
      })),
    };
  }

  const quizOpts = (Array.isArray(parsed.quizOptions) ? parsed.quizOptions : []).slice(0, 3);
  while (quizOpts.length < 3) {
    quizOpts.push(`Pilihan ${quizOpts.length + 1}`);
  }

  const validKinds = new Set(['angka', 'nama', 'kutipan', 'klaim']);
  const factGuard: FactGuardItem[] = (Array.isArray(parsed.factGuard) ? parsed.factGuard : [])
    .slice(0, 8)
    .map((fg, idx) => ({
      id: `fg-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
      kind: (validKinds.has(fg.kind) ? fg.kind : 'klaim') as FactGuardItem['kind'],
      claimText: String(fg.claimText || '').trim(),
      sourceExcerpt: String(fg.sourceExcerpt || '').trim(),
      verified: false,
    }))
    .filter((fg) => fg.claimText.length > 0);

  const finalTitle = String(parsed.title || input.originalTitle).trim();
  const finalWhyImportant = String(parsed.whyImportant || '').trim();
  const normalizedTags = (Array.isArray(parsed.tags) ? parsed.tags : [category.toLowerCase()])
    .map((t) => String(t).trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 5);
  const defaultBankTypes = getDefaultSlideTypesForArticle({
    category,
    tags: normalizedTags,
    title: finalTitle,
    isSensitive,
  });

  const rawTextSlides: AdminCarouselSlide[] = (Array.isArray(parsed.carouselTextSlides) ? parsed.carouselTextSlides : [])
    .map((s, idx): AdminCarouselSlide | null => {
      const fallbackType = defaultBankTypes[idx] || defaultBankTypes[0] || 'A';
      const resolvedType: SlideBankTypeCode = isSensitive
        ? 'SENSITIVE_FACT'
        : resolveSlideTypeFromLabel(s?.slideType, s?.topicLabel, fallbackType);
      const bankDef = SLIDE_BANK[resolvedType];
      const rawBullets = Array.isArray(s?.bullets)
        ? s.bullets
            .map((b) => clampWords(isSensitive ? stripEmojiChars(String(b || '')) : String(b || ''), 10))
            .filter(Boolean)
            .slice(0, 3)
        : [];
      const heading = clampWords(isSensitive ? stripEmojiChars(String(s?.heading || '')) : String(s?.heading || ''), 8);
      const caption =
        rawBullets.length > 0
          ? ''
          : clampWords(isSensitive ? stripEmojiChars(String(s?.caption || '')) : String(s?.caption || ''), 25);
      if (!heading && !caption && rawBullets.length === 0) return null;
      return {
        role: 'content',
        slideType: resolvedType,
        badge: bankDef.label,
        heading: heading || bankDef.label,
        caption,
        ...(rawBullets.length > 0 ? { bullets: rawBullets } : {}),
      };
    })
    .filter((s): s is AdminCarouselSlide => Boolean(s))
    .slice(0, isSensitive ? 1 : 3);

  const carouselSlides: AdminCarouselSlide[] = buildArticleCarouselSlides({
    title: finalTitle,
    imageUrl: '',
    category,
    tags: normalizedTags,
    sourceName: input.mediaName,
    whyImportant: finalWhyImportant,
    intinya,
    paragraphs,
    isSensitive,
    carouselSlides: rawTextSlides.length > 0 ? rawTextSlides : undefined,
  });

  return {
    title: finalTitle,
    category,
    tags: normalizedTags,
    readMinutes,
    intinya,
    whyImportant: finalWhyImportant,
    paragraphs,
    carouselSlides,
    contentKind: parsed.contentKind === 'explainer' ? 'explainer' : 'berita',
    isSensitive,
    poll,
    quiz: {
      question: String(parsed.quizQuestion || 'Apa poin utama dari berita ini?').trim(),
      options: [quizOpts[0], quizOpts[1], quizOpts[2]],
      correctIndex: Math.max(0, Math.min(2, Number(parsed.quizCorrectIndex) || 0)),
      explanation: String(parsed.quizExplanation || intinya[0]).trim(),
    },
    factGuard,
    imagePromptHint: String(parsed.imagePromptHint || parsed.title).trim(),
    imageAlt: String(parsed.imageAlt || `Ilustrasi editorial Kurioz tentang ${parsed.title}`).trim(),
    usage: computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed),
  };
}

// ================= PER-SECTION REGENERATION =================

export async function regenerateArticleTitle(input: {
  originalTitle: string;
  currentTitle: string;
  paragraphs: string[];
  usdToIdr?: number;
}): Promise<{ title: string; usage: TokenCostRecord }> {
  const ai = getGeminiClient();
  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: LIGHTWEIGHT_MODEL,
    contents: `Judul asli: ${input.originalTitle}\nJudul versi sebelumnya (buat sudut pandang baru yang lebih segar): ${input.currentTitle}\n\nRingkasan isi:\n${input.paragraphs.join('\n')}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction:
        'Buat 1 judul berita baru berbahasa Indonesia sederhana untuk aplikasi Kurioz. Maksimal 12 kata, jelas, akurat, tanpa clickbait, berbeda formulasi dari judul sebelumnya.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
        },
        required: ['title'],
      },
    },
  });
  const parsed = JSON.parse((response.text ?? '{}').trim()) as { title?: string };
  return {
    title: (parsed.title || input.currentTitle).trim(),
    usage: computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed),
  };
}

export async function regenerateArticleSummary(input: {
  title: string;
  paragraphs: string[];
  usdToIdr?: number;
}): Promise<{ intinya: [string, string, string]; whyImportant: string; usage: TokenCostRecord }> {
  const ai = getGeminiClient();
  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: LIGHTWEIGHT_MODEL,
    contents: `Judul: ${input.title}\n\nIsi artikel:\n${input.paragraphs.join('\n\n')}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction:
        'Buat ulang ringkasan "Intinya" (tepat 3 poin bullet singkat, kalimat maksimal 18 kata) dan 1 kalimat "Kenapa ini penting buat kamu?" dalam bahasa Indonesia sederhana setara SMP, netral, tanpa clickbait.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intinya: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          whyImportant: { type: Type.STRING },
        },
        required: ['intinya', 'whyImportant'],
      },
    },
  });
  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    intinya?: string[];
    whyImportant?: string;
  };
  const pts = Array.isArray(parsed.intinya) ? parsed.intinya.filter(Boolean) : [];
  return {
    intinya: [
      pts[0] || 'Ringkasan poin pertama.',
      pts[1] || 'Ringkasan poin kedua.',
      pts[2] || 'Ringkasan poin ketiga.',
    ],
    whyImportant: (parsed.whyImportant || 'Membantumu memahami perubahan penting secara cepat.').trim(),
    usage: computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed),
  };
}

export async function regenerateSingleCarouselSlide(input: {
  title: string;
  category: CoreCategoryId;
  tags: string[];
  sourceName: string;
  originalContent: string;
  paragraphs: string[];
  intinya: string[];
  isSensitive: boolean;
  slideType: SlideBankTypeCode;
  otherSlidesSummary?: string[];
  usdToIdr?: number;
}): Promise<{ slide: AdminCarouselSlide; usage: TokenCostRecord }> {
  const ai = getGeminiClient();
  const effectiveType: SlideBankTypeCode = input.isSensitive ? 'SENSITIVE_FACT' : input.slideType;
  const bankDef = SLIDE_BANK[effectiveType] || SLIDE_BANK.A;
  const isPolitics = isPoliticsArticle({
    category: input.category,
    tags: input.tags,
    title: input.title,
  });
  const isEntertainment = isEntertainmentArticle({
    category: input.category,
    tags: input.tags,
    title: input.title,
  });

  const extraRules: string[] = [];
  if (input.isSensitive) {
    extraRules.push(
      'BERITA SENSITIF: Nada tenang, empatik namun faktual, HANYA fakta terkonfirmasi dari sumber, dan DILARANG KERAS memakai emoji atau simbol dekoratif.'
    );
  }
  if (isPolitics) {
    extraRules.push(
      'BERITA POLITIK: Netral 100%, tanpa kata sifat menghakimi. Jika tipe "Dua sisi" (I), tampilkan sudut pandang pendukung dan pengkritik secara seimbang.'
    );
  }
  if (isEntertainment) {
    extraRules.push(
      'BERITA HIBURAN: Hanya fakta terkonfirmasi dari sumber, DILARANG gosip kehidupan pribadi.'
    );
  }

  const sourceBasis = (input.originalContent || '').trim()
    ? `${input.originalContent.slice(0, 6500)}\n\nRingkasan paragraf Kurioz:\n${input.paragraphs.join('\n')}`
    : input.paragraphs.join('\n\n');

  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: REWRITE_MODEL,
    contents: [
      `Judul artikel: ${input.title}`,
      `Kategori: ${input.category} | Sumber: ${input.sourceName}`,
      `Tipe slide yang diminta: ${bankDef.code} — ${bankDef.label}`,
      `Panduan tipe slide: ${bankDef.promptGuidance}`,
      `Bullet Intinya (DILARANG mengulang kalimat yang sama persis dengan poin-poin ini):\n${input.intinya.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
      input.otherSlidesSummary?.length
        ? `Isi slide carousel lain (jangan duplikasi sudut pandang ini):\n${input.otherSlidesSummary.join('\n')}`
        : '',
      `Teks sumber artikel:\n${sourceBasis}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: [
        'Kamu adalah editor carousel senior di platform berita Indonesia "Kurioz".',
        'Tugasmu membuat tepat 1 slide isi carousel sesuai tipe slide yang diminta.',
        'Aturan wajib:',
        '1. Semua angka, nama, tanggal, dan kutipan WAJIB berasal dari teks sumber; JANGAN mengarang fakta baru.',
        '2. Judul slide (heading) MAKSIMAL 8 kata, padat dan jelas.',
        '3. Pilih salah satu format isi: caption singkat MAKSIMAL 25 kata ATAU bullets maksimal 3 poin sangat pendek (masing-masing maks 8 kata). Jika memakai bullets, kosongkan caption.',
        '4. DILARANG mengulang kalimat yang sama dengan bullet Intinya.',
        '5. Bahasa Indonesia santai, mudah dipahami, tanpa clickbait, tanpa maskot, dan bukan pertanyaan poll.',
        ...extraRules,
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          heading: {
            type: Type.STRING,
            description: 'Judul singkat slide maksimal 8 kata.',
          },
          caption: {
            type: Type.STRING,
            description: 'Penjelasan maksimal 25 kata (kosongkan jika mengisi bullets).',
          },
          bullets: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Opsional: maksimal 3 poin sangat pendek (maks 8 kata per poin).',
          },
        },
        required: ['heading', 'caption'],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Model AI tidak mengembalikan teks slide carousel.');
  }

  const parsed = JSON.parse(rawText) as {
    heading?: string;
    caption?: string;
    bullets?: string[];
  };

  const cleanBullets = Array.isArray(parsed.bullets)
    ? parsed.bullets
        .map((b) => clampWords(input.isSensitive ? stripEmojiChars(String(b || '')) : String(b || ''), 10))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const heading = clampWords(
    input.isSensitive ? stripEmojiChars(String(parsed.heading || '')) : String(parsed.heading || ''),
    8
  );
  const caption =
    cleanBullets.length > 0
      ? ''
      : clampWords(
          input.isSensitive ? stripEmojiChars(String(parsed.caption || '')) : String(parsed.caption || ''),
          25
        );

  return {
    slide: {
      role: 'content',
      slideType: effectiveType,
      badge: bankDef.label,
      heading: heading || bankDef.label,
      caption,
      ...(cleanBullets.length > 0 ? { bullets: cleanBullets } : {}),
    },
    usage: computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed),
  };
}

// ================= BRAND-CONSISTENT 4:5 EDITORIAL ILLUSTRATION GENERATOR =================
// Uses gemini-4-hydrogen for art direction (structured scene JSON) -> compiles crisp, XSS-safe 4:5 editorial SVG (800x1000) without real people's faces.

interface EditorialVisualBlueprint {
  motif: 'orbit' | 'bars' | 'waves' | 'grid' | 'leaf' | 'prism' | 'pulse' | 'arch';
  accentHex: string;
  secondaryHex: string;
  bgTone: 'navy' | 'slate' | 'forest' | 'terracotta' | 'cobalt';
  kickerLabel: string;
  captionLine: string;
  altText: string;
}

const BRAND_PALETTES: Record<
  EditorialVisualBlueprint['bgTone'],
  { bg1: string; bg2: string; surface: string; ink: string; accent: string; soft: string }
> = {
  navy: {
    bg1: '#0F172A',
    bg2: '#1E293B',
    surface: '#26354F',
    ink: '#F8FAFC',
    accent: '#3B82F6',
    soft: '#93C5FD',
  },
  slate: {
    bg1: '#18181B',
    bg2: '#27272A',
    surface: '#3F3F46',
    ink: '#FAFAFA',
    accent: '#60A5FA',
    soft: '#CBD5E1',
  },
  forest: {
    bg1: '#0D261F',
    bg2: '#143B30',
    surface: '#1F5143',
    ink: '#F0FDF4',
    accent: '#34D399',
    soft: '#A7F3D0',
  },
  terracotta: {
    bg1: '#2A1812',
    bg2: '#43251B',
    surface: '#5C3426',
    ink: '#FFFBEB',
    accent: '#F59E0B',
    soft: '#FDE68A',
  },
  cobalt: {
    bg1: '#0E1F3D',
    bg2: '#173466',
    surface: '#22498A',
    ink: '#EFF6FF',
    accent: '#38BDF8',
    soft: '#BAE6FD',
  },
};

function escapeSvgText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function renderMotifGeometry(
  motif: EditorialVisualBlueprint['motif'],
  accent: string,
  soft: string,
  surface: string,
  seed: number
): string {
  const shiftX = (seed % 7) * 8 - 24;
  const shiftY = ((seed >> 3) % 7) * 8 - 24;

  switch (motif) {
    case 'bars':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <rect x="120" y="420" width="90" height="230" rx="18" fill="${surface}" />
          <rect x="240" y="320" width="90" height="330" rx="18" fill="${accent}" opacity="0.88" />
          <rect x="360" y="230" width="90" height="420" rx="18" fill="${soft}" opacity="0.92" />
          <rect x="480" y="360" width="90" height="290" rx="18" fill="${surface}" />
          <rect x="600" y="180" width="90" height="470" rx="18" fill="${accent}" />
          <path d="M140 380 L285 280 L405 190 L525 305 L645 140" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" />
          <circle cx="645" cy="140" r="14" fill="#FFFFFF" />
        </g>`;
    case 'waves':
      return `
        <g transform="translate(0, ${shiftY})">
          <path d="M-40 340 C160 220, 320 460, 520 340 C660 250, 760 300, 860 240 L860 720 L-40 720 Z" fill="${surface}" opacity="0.8" />
          <path d="M-40 430 C180 310, 360 540, 560 410 C700 320, 780 390, 860 340 L860 720 L-40 720 Z" fill="${accent}" opacity="0.72" />
          <path d="M-40 530 C210 430, 380 610, 610 500 C730 440, 800 490, 860 460 L860 720 L-40 720 Z" fill="${soft}" opacity="0.35" />
          <circle cx="${580 + shiftX}" cy="210" r="68" fill="${soft}" opacity="0.88" />
        </g>`;
    case 'leaf':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <circle cx="400" cy="390" r="230" fill="${surface}" opacity="0.7" />
          <path d="M400 170 C560 220, 610 380, 400 590 C190 380, 240 220, 400 170 Z" fill="${accent}" opacity="0.85" />
          <path d="M400 225 C490 270, 520 380, 400 530 C280 380, 310 270, 400 225 Z" fill="${soft}" opacity="0.45" />
          <line x1="400" y1="200" x2="400" y2="620" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.85" />
          <line x1="400" y1="330" x2="475" y2="275" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.75" />
          <line x1="400" y1="415" x2="320" y2="355" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.75" />
        </g>`;
    case 'grid':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <rect x="130" y="180" width="245" height="245" rx="32" fill="${surface}" />
          <rect x="405" y="180" width="265" height="150" rx="32" fill="${accent}" />
          <rect x="405" y="360" width="265" height="245" rx="32" fill="${soft}" opacity="0.25" stroke="${soft}" stroke-width="3" />
          <rect x="130" y="455" width="245" height="150" rx="32" fill="${accent}" opacity="0.55" />
          <circle cx="252" cy="302" r="56" fill="${soft}" opacity="0.9" />
          <circle cx="537" cy="482" r="64" fill="${accent}" opacity="0.9" />
        </g>`;
    case 'prism':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <polygon points="400,150 650,590 150,590" fill="${surface}" opacity="0.9" />
          <polygon points="400,150 650,590 400,590" fill="${accent}" opacity="0.82" />
          <polygon points="400,260 550,530 250,530" fill="none" stroke="${soft}" stroke-width="4" opacity="0.85" />
          <circle cx="400" cy="420" r="46" fill="#FFFFFF" opacity="0.9" />
        </g>`;
    case 'pulse':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <circle cx="400" cy="390" r="240" fill="none" stroke="${surface}" stroke-width="3" />
          <circle cx="400" cy="390" r="170" fill="none" stroke="${accent}" stroke-width="4" opacity="0.65" />
          <circle cx="400" cy="390" r="100" fill="${accent}" opacity="0.22" />
          <path d="M110 390 L270 390 L325 270 L395 510 L465 315 L515 390 L690 390" fill="none" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
        </g>`;
    case 'arch':
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <path d="M160 620 L160 360 A240 240 0 0 1 640 360 L640 620 Z" fill="${surface}" />
          <path d="M240 620 L240 390 A160 160 0 0 1 560 390 L560 620 Z" fill="${accent}" opacity="0.85" />
          <circle cx="400" cy="370" r="76" fill="${soft}" />
        </g>`;
    case 'orbit':
    default:
      return `
        <g transform="translate(${shiftX}, ${shiftY})">
          <circle cx="400" cy="390" r="230" fill="none" stroke="${soft}" stroke-width="2.5" stroke-dasharray="10 10" opacity="0.55" />
          <ellipse cx="400" cy="390" rx="275" ry="110" transform="rotate(-24 400 390)" fill="none" stroke="${accent}" stroke-width="5" opacity="0.85" />
          <ellipse cx="400" cy="390" rx="275" ry="110" transform="rotate(28 400 390)" fill="none" stroke="${soft}" stroke-width="3.5" opacity="0.65" />
          <circle cx="400" cy="390" r="96" fill="${accent}" />
          <circle cx="400" cy="390" r="54" fill="${soft}" opacity="0.88" />
          <circle cx="605" cy="275" r="22" fill="#FFFFFF" />
          <circle cx="195" cy="495" r="16" fill="${soft}" />
        </g>`;
  }
}

export async function generateBrandIllustration(input: {
  title: string;
  category: CoreCategoryId;
  promptHint: string;
  usdToIdr?: number;
}): Promise<{ imageUrl: string; imageAlt: string; usage: TokenCostRecord }> {
  let blueprint: EditorialVisualBlueprint;
  let usage: TokenCostRecord = {
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedUsd: 0,
    estimatedIdr: 0,
    callsCount: 0,
  };

  const defaultBgByCat: Record<CoreCategoryId, EditorialVisualBlueprint['bgTone']> = {
    Teknologi: 'cobalt',
    Keuangan: 'navy',
    Kesehatan: 'forest',
    Sains: 'slate',
    'Gaya Hidup': 'terracotta',
  };

  try {
    const ai = getGeminiClient();
    const { response, modelUsed } = await generateContentWithRetry(ai, {
      model: LIGHTWEIGHT_MODEL,
      contents: `Kategori: ${input.category}\nJudul: ${input.title}\nArahan visual: ${input.promptHint}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        systemInstruction:
          'Kamu adalah art director ilustrasi editorial untuk media digital Indonesia "Kurioz". Pilih arahan komposisi abstrak geometris (rasio 4:5, TANPA wajah atau foto tokoh nyata) yang selaras dengan topik berita.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            motif: {
              type: Type.STRING,
              description: 'Pilih satu: orbit, bars, waves, grid, leaf, prism, pulse, arch.',
            },
            bgTone: {
              type: Type.STRING,
              description: 'Pilih satu: navy, slate, forest, terracotta, cobalt.',
            },
            kickerLabel: {
              type: Type.STRING,
              description: 'Label pendek 2-3 kata yang merangkum tema visual (tanpa tanda kutip).',
            },
            captionLine: {
              type: Type.STRING,
              description: 'Satu frasa editorial singkat maksimal 7 kata.',
            },
            altText: {
              type: Type.STRING,
              description: 'Deskripsi alt aksesibilitas berbahasa Indonesia untuk ilustrasi abstrak ini.',
            },
          },
          required: ['motif', 'bgTone', 'kickerLabel', 'captionLine', 'altText'],
        },
      },
    });
    usage = computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed);
    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<EditorialVisualBlueprint>;
    const validMotifs: EditorialVisualBlueprint['motif'][] = [
      'orbit',
      'bars',
      'waves',
      'grid',
      'leaf',
      'prism',
      'pulse',
      'arch',
    ];
    const validTones: EditorialVisualBlueprint['bgTone'][] = [
      'navy',
      'slate',
      'forest',
      'terracotta',
      'cobalt',
    ];
    blueprint = {
      motif: validMotifs.includes(parsed.motif as EditorialVisualBlueprint['motif'])
        ? (parsed.motif as EditorialVisualBlueprint['motif'])
        : 'orbit',
      bgTone: validTones.includes(parsed.bgTone as EditorialVisualBlueprint['bgTone'])
        ? (parsed.bgTone as EditorialVisualBlueprint['bgTone'])
        : defaultBgByCat[input.category],
      accentHex: '',
      secondaryHex: '',
      kickerLabel: (parsed.kickerLabel || input.category).slice(0, 36),
      captionLine: (parsed.captionLine || input.title).slice(0, 64),
      altText:
        parsed.altText ||
        `Ilustrasi editorial abstrak Kurioz untuk berita ${input.category}: ${input.title}`,
    };
  } catch {
    blueprint = {
      motif: input.category === 'Keuangan' ? 'bars' : input.category === 'Kesehatan' ? 'pulse' : input.category === 'Sains' ? 'waves' : 'orbit',
      bgTone: defaultBgByCat[input.category],
      accentHex: '',
      secondaryHex: '',
      kickerLabel: input.category,
      captionLine: input.title.slice(0, 56),
      altText: `Ilustrasi editorial Kurioz tentang ${input.title}`,
    };
  }

  const palette = BRAND_PALETTES[blueprint.bgTone];
  const seed = crypto.randomBytes(2).readUInt16BE(0);
  const geometry = renderMotifGeometry(blueprint.motif, palette.accent, palette.soft, palette.surface, seed);
  const headlineLines = wrapLines(blueprint.captionLine, 26, 3);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000" role="img" aria-label="${escapeSvgText(blueprint.altText)}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bg1}" />
      <stop offset="100%" stop-color="${palette.bg2}" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="55%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${palette.bg1}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="800" height="1000" fill="url(#bg)" />
  <rect width="800" height="1000" fill="url(#glow)" />
  <g opacity="0.14">
    <line x1="64" y1="0" x2="64" y2="1000" stroke="#FFFFFF" stroke-width="1" />
    <line x1="736" y1="0" x2="736" y2="1000" stroke="#FFFFFF" stroke-width="1" />
    <line x1="0" y1="112" x2="800" y2="112" stroke="#FFFFFF" stroke-width="1" />
    <line x1="0" y1="712" x2="800" y2="712" stroke="#FFFFFF" stroke-width="1" />
  </g>
  ${geometry}
  <text x="64" y="80" fill="${palette.soft}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600" letter-spacing="2">KURIOZ · ${escapeSvgText(input.category.toUpperCase())}</text>
  <text x="64" y="768" fill="${palette.soft}" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="600">${escapeSvgText(blueprint.kickerLabel)}</text>
  ${headlineLines
    .map(
      (line, idx) =>
        `<text x="64" y="${824 + idx * 52}" fill="${palette.ink}" font-family="Georgia, serif" font-size="40" font-weight="700">${escapeSvgText(line)}</text>`
    )
    .join('\n  ')}
  <text x="64" y="962" fill="${palette.soft}" opacity="0.72" font-family="system-ui, -apple-system, sans-serif" font-size="18">Ilustrasi Editorial AI · Rasio 4:5 · Tanpa Wajah Tokoh Nyata</text>
</svg>`;

  const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `ai-illus-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.svg`;
  const targetPath = path.resolve(uploadDir, filename);
  if (!targetPath.startsWith(uploadDir + path.sep)) {
    throw new Error('Path ilustrasi tidak valid.');
  }
  fs.writeFileSync(targetPath, svg, 'utf8');

  return {
    imageUrl: `/uploads/${filename}`,
    imageAlt: blueprint.altText,
    usage,
  };
}

// ================= HIGH-IMPACT 4:5 VISUAL TEXT SLIDE GENERATOR (GEMINI) =================

const VISUAL_SLIDE_THEMES: Record<
  AdminImageSlideLayout['themeTone'],
  {
    bg1: string;
    bg2: string;
    card: string;
    border: string;
    accent: string;
    accentSoft: string;
    ink: string;
    muted: string;
  }
> = {
  velvet_pink: {
    bg1: '#0E0B14',
    bg2: '#1C1329',
    card: '#231934',
    border: '#3D2C56',
    accent: '#F9A8D4',
    accentSoft: '#FCE7F3',
    ink: '#FFFFFF',
    muted: '#C8C1D8',
  },
  deep_cobalt: {
    bg1: '#0A101E',
    bg2: '#14223D',
    card: '#1B2D4F',
    border: '#2D4573',
    accent: '#93C5FD',
    accentSoft: '#DBEAFE',
    ink: '#FFFFFF',
    muted: '#B8C7E0',
  },
  emerald_ink: {
    bg1: '#091613',
    bg2: '#122923',
    card: '#17372F',
    border: '#275347',
    accent: '#6EE7B7',
    accentSoft: '#D1FAE5',
    ink: '#FFFFFF',
    muted: '#B4D4C9',
  },
  amber_noir: {
    bg1: '#15100B',
    bg2: '#271D12',
    card: '#332517',
    border: '#523C24',
    accent: '#FCD34D',
    accentSoft: '#FEF3C7',
    ink: '#FFFFFF',
    muted: '#DFCBB5',
  },
  violet_plum: {
    bg1: '#110C1D',
    bg2: '#211638',
    card: '#2A1D47',
    border: '#44326E',
    accent: '#C4B5FD',
    accentSoft: '#EDE9FE',
    ink: '#FFFFFF',
    muted: '#CBC2E3',
  },
};

function renderHighlightedLineSvg(
  line: string,
  highlightPhrase: string,
  x: number,
  y: number,
  fontSize: number,
  ink: string,
  accent: string
): string {
  const cleanHighlight = highlightPhrase.trim();
  if (cleanHighlight.length >= 3) {
    const lowerLine = line.toLowerCase();
    const lowerHit = cleanHighlight.toLowerCase();
    const idx = lowerLine.indexOf(lowerHit);
    if (idx !== -1) {
      const before = line.slice(0, idx);
      const hit = line.slice(idx, idx + cleanHighlight.length);
      const after = line.slice(idx + cleanHighlight.length);
      return `<text x="${x}" y="${y}" fill="${ink}" font-family="'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="-0.8">${escapeSvgText(before)}<tspan fill="${accent}">${escapeSvgText(hit)}</tspan>${escapeSvgText(after)}</text>`;
    }
    // Check word-level match if highlightPhrase spans across wrapped lines
    const hitWords = cleanHighlight
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    if (hitWords.length > 0) {
      const tokens = line.split(/(\s+)/);
      let matchedAny = false;
      const rendered = tokens
        .map((tok) => {
          const norm = tok.toLowerCase().replace(/[^a-z0-9\u00C0-\u024F]/gi, '');
          if (norm && hitWords.includes(norm)) {
            matchedAny = true;
            return `<tspan fill="${accent}">${escapeSvgText(tok)}</tspan>`;
          }
          return escapeSvgText(tok);
        })
        .join('');
      if (matchedAny) {
        return `<text x="${x}" y="${y}" fill="${ink}" font-family="'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="-0.8">${rendered}</text>`;
      }
    }
  }
  return `<text x="${x}" y="${y}" fill="${ink}" font-family="'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="700" letter-spacing="-0.8">${escapeSvgText(line)}</text>`;
}

function compileVisualTextSlideSvg(
  layout: AdminImageSlideLayout,
  meta: { category: CoreCategoryId; sourceName: string; altText: string }
): string {
  const theme = VISUAL_SLIDE_THEMES[layout.themeTone] ?? VISUAL_SLIDE_THEMES.velvet_pink;
  const hasStat = layout.heroStat.trim().length > 0 && layout.layoutVariant === 'bold_stat';
  const takeaways = layout.keyTakeaways.filter(Boolean).slice(0, 2);

  let bodyMarkup = '';

  if (hasStat) {
    const headlineLines = wrapLines(layout.displayHeadline, 20, 3);
    const deckLines = wrapLines(layout.subDeck, 40, 2);
    const headlineStartY = 448;
    const headlineBlock = headlineLines
      .map((line, i) =>
        renderHighlightedLineSvg(line, layout.highlightPhrase, 64, headlineStartY + i * 64, 52, theme.ink, theme.accent)
      )
      .join('\n  ');
    const deckStartY = headlineStartY + headlineLines.length * 64 + 34;
    const deckBlock = deckLines
      .map(
        (line, i) =>
          `<text x="64" y="${deckStartY + i * 36}" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="25" font-weight="500">${escapeSvgText(line)}</text>`
      )
      .join('\n  ');

    bodyMarkup = `
  <rect x="64" y="148" width="672" height="206" rx="28" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  <text x="98" y="196" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="20" font-weight="700" letter-spacing="1.6">${escapeSvgText(layout.kicker.toUpperCase())}</text>
  <text x="98" y="286" fill="${theme.ink}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="82" font-weight="700" letter-spacing="-2">${escapeSvgText(layout.heroStat.slice(0, 14))}</text>
  <text x="98" y="328" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="22" font-weight="500">${escapeSvgText(layout.heroStatLabel.slice(0, 46))}</text>
  ${headlineBlock}
  ${deckBlock}
  ${
    takeaways.length > 0
      ? `<line x1="64" y1="760" x2="736" y2="760" stroke="${theme.border}" stroke-width="1.5" />
  ${takeaways
    .map(
      (pt, idx) =>
        `<circle cx="76" cy="${802 + idx * 44}" r="6" fill="${theme.accent}" />
  <text x="98" y="${810 + idx * 44}" fill="${theme.accentSoft}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="23" font-weight="600">${escapeSvgText(pt.slice(0, 48))}</text>`
    )
    .join('\n  ')}`
      : ''
  }`;
  } else if (layout.layoutVariant === 'quote_highlight') {
    const headlineLines = wrapLines(layout.displayHeadline, 19, 4);
    const deckLines = wrapLines(layout.subDeck, 38, 3);
    const headlineStartY = 278;
    const headlineBlock = headlineLines
      .map((line, i) =>
        renderHighlightedLineSvg(line, layout.highlightPhrase, 64, headlineStartY + i * 68, 56, theme.ink, theme.accent)
      )
      .join('\n  ');
    const cardY = Math.max(570, headlineStartY + headlineLines.length * 68 + 24);
    const deckBlock = deckLines
      .map(
        (line, i) =>
          `<text x="96" y="${cardY + 56 + i * 36}" fill="${theme.ink}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="25" font-weight="500">${escapeSvgText(line)}</text>`
      )
      .join('\n  ');

    bodyMarkup = `
  <text x="58" y="218" fill="${theme.accent}" opacity="0.22" font-family="Georgia, serif" font-size="180" font-weight="700">“</text>
  <rect x="64" y="150" width="22" height="6" rx="3" fill="${theme.accent}" />
  <text x="98" y="160" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="20" font-weight="700" letter-spacing="1.8">${escapeSvgText(layout.kicker.toUpperCase())}</text>
  ${headlineBlock}
  <rect x="64" y="${cardY}" width="672" height="${Math.min(250, 80 + deckLines.length * 38 + (takeaways[0] ? 44 : 0))}" rx="26" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  ${deckBlock}
  ${
    takeaways[0]
      ? `<text x="96" y="${cardY + 70 + deckLines.length * 36}" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="21" font-weight="700">→ ${escapeSvgText(takeaways[0].slice(0, 46))}</text>`
      : ''
  }`;
  } else if (layout.layoutVariant === 'poster_stack') {
    const headlineLines = wrapLines(layout.displayHeadline, 17, 4);
    const headlineStartY = 258;
    const headlineBlock = headlineLines
      .map((line, i) =>
        renderHighlightedLineSvg(line, layout.highlightPhrase, 64, headlineStartY + i * 74, 60, theme.ink, theme.accent)
      )
      .join('\n  ');
    const deckLines = wrapLines(layout.subDeck, 40, 2);
    const deckY = Math.min(620, headlineStartY + headlineLines.length * 74 + 26);
    const deckBlock = deckLines
      .map(
        (line, i) =>
          `<text x="64" y="${deckY + i * 36}" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="25" font-weight="500">${escapeSvgText(line)}</text>`
      )
      .join('\n  ');

    const tileY = 716;
    const tile1Lines = wrapLines(takeaways[0] || layout.heroStatLabel || layout.kicker, 18, 2);
    const tile2Lines = wrapLines(takeaways[1] || layout.swipeCta, 18, 2);

    bodyMarkup = `
  <rect x="64" y="144" width="${Math.min(460, Math.max(180, layout.kicker.length * 14 + 48))}" height="44" rx="22" fill="${theme.card}" stroke="${theme.accent}" stroke-width="1.5" />
  <text x="88" y="173" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="19" font-weight="700" letter-spacing="1.4">${escapeSvgText(layout.kicker.toUpperCase())}</text>
  ${headlineBlock}
  ${deckBlock}
  <rect x="64" y="${tileY}" width="324" height="148" rx="24" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  <text x="90" y="${tileY + 42}" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="18" font-weight="700">POIN 01</text>
  ${tile1Lines
    .map(
      (l, i) =>
        `<text x="90" y="${tileY + 80 + i * 32}" fill="${theme.ink}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="23" font-weight="700">${escapeSvgText(l)}</text>`
    )
    .join('\n  ')}
  <rect x="412" y="${tileY}" width="324" height="148" rx="24" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  <text x="438" y="${tileY + 42}" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="18" font-weight="700">POIN 02</text>
  ${tile2Lines
    .map(
      (l, i) =>
        `<text x="438" y="${tileY + 80 + i * 32}" fill="${theme.ink}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="23" font-weight="700">${escapeSvgText(l)}</text>`
    )
    .join('\n  ')}`;
  } else {
    // editorial_split (default high-impact poster)
    const headlineLines = wrapLines(layout.displayHeadline, 18, 4);
    const headlineStartY = 264;
    const headlineBlock = headlineLines
      .map((line, i) =>
        renderHighlightedLineSvg(line, layout.highlightPhrase, 64, headlineStartY + i * 70, 56, theme.ink, theme.accent)
      )
      .join('\n  ');
    const panelY = Math.max(584, headlineStartY + headlineLines.length * 70 + 24);
    const deckLines = wrapLines(layout.subDeck, 38, 2);

    bodyMarkup = `
  <text x="64" y="176" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="21" font-weight="700" letter-spacing="1.8">${escapeSvgText(layout.kicker.toUpperCase())}</text>
  <line x1="64" y1="196" x2="176" y2="196" stroke="${theme.accent}" stroke-width="4" stroke-linecap="round" />
  ${headlineBlock}
  <rect x="64" y="${panelY}" width="672" height="${Math.min(280, 96 + deckLines.length * 36 + takeaways.length * 42)}" rx="28" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5" />
  ${deckLines
    .map(
      (line, i) =>
        `<text x="96" y="${panelY + 52 + i * 35}" fill="${theme.ink}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="25" font-weight="600">${escapeSvgText(line)}</text>`
    )
    .join('\n  ')}
  ${takeaways
    .map(
      (pt, idx) =>
        `<circle cx="104" cy="${panelY + 74 + deckLines.length * 35 + idx * 40}" r="5.5" fill="${theme.accent}" />
  <text x="124" y="${panelY + 82 + deckLines.length * 35 + idx * 40}" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="22" font-weight="500">${escapeSvgText(pt.slice(0, 44))}</text>`
    )
    .join('\n  ')}`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000" role="img" aria-label="${escapeSvgText(meta.altText)}">
  <defs>
    <linearGradient id="slideBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bg1}" />
      <stop offset="100%" stop-color="${theme.bg2}" />
    </linearGradient>
    <radialGradient id="topGlow" cx="84%" cy="14%" r="54%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.26" />
      <stop offset="100%" stop-color="${theme.bg1}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="bottomGlow" cx="18%" cy="88%" r="48%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.16" />
      <stop offset="100%" stop-color="${theme.bg2}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="800" height="1000" fill="url(#slideBg)" />
  <rect width="800" height="1000" fill="url(#topGlow)" />
  <rect width="800" height="1000" fill="url(#bottomGlow)" />
  <g opacity="0.12">
    <line x1="64" y1="108" x2="736" y2="108" stroke="#FFFFFF" stroke-width="1" />
    <line x1="64" y1="904" x2="736" y2="904" stroke="#FFFFFF" stroke-width="1" />
  </g>
  <text x="64" y="80" fill="${theme.accentSoft}" font-family="'Open Sans', system-ui, sans-serif" font-size="21" font-weight="700" letter-spacing="2.2">KURIOZ · ${escapeSvgText(meta.category.toUpperCase())}</text>
  <text x="736" y="80" text-anchor="end" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="19" font-weight="600" letter-spacing="1.2">SLIDE 01</text>
  ${bodyMarkup}
  <text x="64" y="948" fill="${theme.muted}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="20" font-weight="500">Sumber: ${escapeSvgText(meta.sourceName.slice(0, 28))}</text>
  <text x="736" y="948" text-anchor="end" fill="${theme.accent}" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-size="20" font-weight="700">${escapeSvgText(layout.swipeCta.slice(0, 28))}</text>
</svg>`;
}

export async function generateHeadlineVisualSlide(input: {
  title: string;
  category: CoreCategoryId;
  sourceName: string;
  paragraphs: string[];
  intinya?: string[];
  whyImportant?: string;
  promptHint?: string;
  usdToIdr?: number;
}): Promise<{
  imageUrl: string;
  imageAlt: string;
  layout: AdminImageSlideLayout;
  usage: TokenCostRecord;
}> {
  const ai = getGeminiClient();

  const bodyExcerpt = [
    ...(input.intinya ?? []).filter(Boolean).map((p, i) => `Intinya ${i + 1}: ${p}`),
    input.whyImportant ? `Kenapa penting: ${input.whyImportant}` : '',
    ...input.paragraphs.filter(Boolean).slice(0, 6),
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 4500);

  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: REWRITE_MODEL,
    contents: [
      `Kategori: ${input.category}`,
      `Sumber: ${input.sourceName}`,
      `Headline artikel: ${input.title}`,
      input.promptHint?.trim() ? `Arahan visual khusus editor: ${input.promptHint.trim()}` : '',
      `Isi artikel:\n${bodyExcerpt || input.title}`,
    ]
      .filter(Boolean)
      .join('\n\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Kamu adalah art director & editorial designer senior untuk media digital Indonesia "Kurioz". Tugasmu merancang tata letak teks visual berdampak tinggi (high-impact visual text layout) untuk Slide 1 (Cover rasio 4:5) IG Carousel dari headline dan isi artikel. Prinsip wajib: (1) Bahasa Indonesia tajam, modern, mudah dipindai dalam 2 detik, tanpa clickbait murahan; (2) Pilih layoutVariant paling cocok: "bold_stat" JIKA ada angka/persentase/durasi/rupiah penting di artikel (isi heroStat singkat maks 10 karakter seperti "10 MENIT", "5 TAHUN", "+15%", "Rp25 RB"), atau "editorial_split" / "quote_highlight" / "poster_stack" untuk berita non-angka; (3) displayHeadline maksimal 8 kata, padat dan berdaya tarik kuat; (4) highlightPhrase adalah tepat 1–3 kata PERSIS yang ada di dalam displayHeadline untuk disorot warna aksen; (5) subDeck maksimal 16 kata yang merangkum inti/dampak dari isi artikel; (6) keyTakeaways tepat 2 poin sangat singkat (masing-masing maks 6 kata); (7) Pilih themeTone sesuai nuansa kategori (Teknologi -> deep_cobalt/violet_plum, Keuangan -> amber_noir/deep_cobalt, Kesehatan -> emerald_ink, Sains -> deep_cobalt/emerald_ink, Gaya Hidup -> velvet_pink/violet_plum).',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          layoutVariant: {
            type: Type.STRING,
            description: 'Salah satu: editorial_split, bold_stat, quote_highlight, poster_stack.',
          },
          themeTone: {
            type: Type.STRING,
            description: 'Salah satu: velvet_pink, deep_cobalt, emerald_ink, amber_noir, violet_plum.',
          },
          kicker: {
            type: Type.STRING,
            description: 'Label pendek 2–4 kata di atas headline (contoh: ATURAN BARU GADGET).',
          },
          heroStat: {
            type: Type.STRING,
            description: 'Angka/metrik utama dari isi artikel maks 10 karakter jika layoutVariant="bold_stat" (contoh: "10 MENIT", "5 TAHUN", "Rp25 RB"), atau string kosong "".',
          },
          heroStatLabel: {
            type: Type.STRING,
            description: 'Keterangan 2–5 kata untuk heroStat, atau string kosong "".',
          },
          displayHeadline: {
            type: Type.STRING,
            description: 'Headline visual poster berdampak tinggi, 4–8 kata.',
          },
          highlightPhrase: {
            type: Type.STRING,
            description: '1–3 kata persis yang muncul di dalam displayHeadline untuk disorot warna aksen.',
          },
          subDeck: {
            type: Type.STRING,
            description: '1 kalimat penguat ringkas dari isi artikel, maksimal 16 kata.',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tepat 2 poin ringkas masing-masing maksimal 6 kata.',
          },
          swipeCta: {
            type: Type.STRING,
            description: 'Ajakan geser singkat (contoh: "Geser untuk intinya →").',
          },
          altText: {
            type: Type.STRING,
            description: 'Teks alt aksesibilitas berbahasa Indonesia untuk slide cover 4:5 ini.',
          },
        },
        required: [
          'layoutVariant',
          'themeTone',
          'kicker',
          'heroStat',
          'heroStatLabel',
          'displayHeadline',
          'highlightPhrase',
          'subDeck',
          'keyTakeaways',
          'swipeCta',
          'altText',
        ],
      },
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error('Gemini API tidak mengembalikan tata letak slide visual.');
  }

  const parsed = JSON.parse(rawText) as Partial<AdminImageSlideLayout> & { altText?: string };

  const validVariants: AdminImageSlideLayout['layoutVariant'][] = [
    'editorial_split',
    'bold_stat',
    'quote_highlight',
    'poster_stack',
  ];
  const validTones: AdminImageSlideLayout['themeTone'][] = [
    'velvet_pink',
    'deep_cobalt',
    'emerald_ink',
    'amber_noir',
    'violet_plum',
  ];
  const defaultToneByCat: Record<CoreCategoryId, AdminImageSlideLayout['themeTone']> = {
    Teknologi: 'deep_cobalt',
    Keuangan: 'amber_noir',
    Kesehatan: 'emerald_ink',
    Sains: 'violet_plum',
    'Gaya Hidup': 'velvet_pink',
  };

  const heroStat = String(parsed.heroStat || '').trim().slice(0, 14);
  let layoutVariant: AdminImageSlideLayout['layoutVariant'] = validVariants.includes(
    parsed.layoutVariant as AdminImageSlideLayout['layoutVariant']
  )
    ? (parsed.layoutVariant as AdminImageSlideLayout['layoutVariant'])
    : 'editorial_split';
  if (layoutVariant === 'bold_stat' && !heroStat) {
    layoutVariant = 'editorial_split';
  }

  const layout: AdminImageSlideLayout = {
    layoutVariant,
    themeTone: validTones.includes(parsed.themeTone as AdminImageSlideLayout['themeTone'])
      ? (parsed.themeTone as AdminImageSlideLayout['themeTone'])
      : defaultToneByCat[input.category],
    kicker: String(parsed.kicker || input.category).trim().slice(0, 34),
    heroStat,
    heroStatLabel: String(parsed.heroStatLabel || '').trim().slice(0, 48),
    displayHeadline: String(parsed.displayHeadline || input.title).trim().slice(0, 90),
    highlightPhrase: String(parsed.highlightPhrase || '').trim().slice(0, 36),
    subDeck: String(parsed.subDeck || input.whyImportant || input.intinya?.[0] || '')
      .trim()
      .slice(0, 140),
    keyTakeaways: (Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways : [])
      .map((item) => String(item || '').trim().slice(0, 52))
      .filter(Boolean)
      .slice(0, 2),
    swipeCta: String(parsed.swipeCta || 'Geser untuk intinya →').trim().slice(0, 30),
  };

  const imageAlt =
    String(parsed.altText || '').trim() ||
    `Slide cover visual 4:5 Kurioz: ${layout.displayHeadline}`;

  const svg = compileVisualTextSlideSvg(layout, {
    category: input.category,
    sourceName: input.sourceName || 'Kurioz',
    altText: imageAlt,
  });

  const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `ai-slide-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.svg`;
  const targetPath = path.resolve(uploadDir, filename);
  if (!targetPath.startsWith(uploadDir + path.sep)) {
    throw new Error('Path slide visual tidak valid.');
  }
  fs.writeFileSync(targetPath, svg, 'utf8');

  return {
    imageUrl: `/uploads/${filename}`,
    imageAlt,
    layout,
    usage: computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed),
  };
}

// ================= AUTO NEWS SOURCING: EMBEDDINGS & AI SCORING =================

export async function embedTextsForClustering(texts: string[]): Promise<Array<number[] | null>> {
  if (texts.length === 0) return [];
  if (!process.env.GEMINI_API_KEY) {
    return texts.map(() => null);
  }
  const ai = getGeminiClient();
  const vectors: Array<number[] | null> = [];

  for (const rawText of texts) {
    const clean = rawText.trim().slice(0, 600);
    if (!clean) {
      vectors.push(null);
      continue;
    }
    try {
      const res = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [clean],
      });
      const values = res.embeddings?.[0]?.values;
      if (Array.isArray(values) && values.length > 0) {
        vectors.push(values);
      } else {
        vectors.push(null);
      }
    } catch {
      vectors.push(null);
    }
  }
  return vectors;
}

export interface ClusterAiScoreOutput {
  score: number;
  breakdown: ClusterScoreBreakdown;
  category: SourcingCategoryId;
  categoryValidated: boolean;
  categoryValidationNote: string | null;
  reason: string;
  flags: ClusterAiFlags;
  usage: TokenCostRecord;
}

export async function scoreStoryClusterWithAi(input: {
  canonicalTitle: string;
  defaultCategory: SourcingCategoryId;
  matchedKeywords?: string[];
  sources: Array<{
    sourceName: string;
    trustWeight: number;
    title: string;
    snippet: string;
    publishedAt: string;
  }>;
  recentRejections: SourcingRejectionFeedback[];
  usdToIdr?: number;
}): Promise<ClusterAiScoreOutput> {
  const ai = getGeminiClient();

  const hoursAgoList = input.sources.map((s) => {
    const ms = Date.now() - new Date(s.publishedAt).getTime();
    return Number.isFinite(ms) && ms >= 0 ? Math.max(0, Math.round(ms / 3600_000)) : 2;
  });
  const freshestHours = hoursAgoList.length > 0 ? Math.min(...hoursAgoList) : 1;

  const rejectionContext =
    input.recentRejections.length > 0
      ? `\n\nRiwayat penolakan redaksi terbaru (turunkan skor jika pola serupa muncul):\n${input.recentRejections
          .slice(0, 8)
          .map((r) => `- [${r.category}] "${r.title}" ditolak karena: ${r.reason}`)
          .join('\n')}`
      : '';

  const sourcesText = input.sources
    .slice(0, 6)
    .map(
      (s, i) =>
        `${i + 1}. ${s.sourceName} (bobot kepercayaan ${s.trustWeight}/5) — "${s.title}"\n   Cuplikan: ${s.snippet || '-'}`
    )
    .join('\n');

  const kwLine =
    input.matchedKeywords && input.matchedKeywords.length > 0
      ? `Kata kunci terdeteksi (keyword matching): ${input.matchedKeywords.join(', ')}`
      : 'Kata kunci terdeteksi: tidak ada kecocokan eksplisit';

  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: LIGHTWEIGHT_MODEL,
    contents: [
      `Judul utama cluster: ${input.canonicalTitle}`,
      `Kategori ditetapkan dari feed sumber (JANGAN klasifikasi ulang dari nol, cukup validasi): ${input.defaultCategory}`,
      kwLine,
      `Jumlah media yang memberitakan: ${input.sources.length} media`,
      `Umur berita terbaru: sekitar ${freshestHours} jam lalu`,
      `Daftar sumber dalam cluster:\n${sourcesText}${rejectionContext}`,
    ].join('\n\n'),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction:
        'Kamu adalah kurator berita senior di platform berita Indonesia "Kurioz" (audiens 18–40 tahun). Berita sudah memiliki kategori awal dari feed sumbernya (Teknologi, Ekonomi, Politik, Kesehatan, Olahraga, Hiburan, Gaya Hidup, Sains). Tugasmu HANYA MEMVALIDASI apakah berita sesuai dengan kategori yang ditetapkan tersebut (set categoryValidated=true jika sesuai/relevan, atau false jika melenceng dengan categoryValidationNote singkat), BUKAN mengklasifikasi ulang dari nol. Nilai cluster dengan skor objektif 0–100 berdasarkan 5 komponen:\n' +
        '1. publicImportance (0–25): Pentingnya dampak bagi publik Indonesia sehari-hari.\n' +
        '2. discussionPotential (0–20): Daya tarik diskusi sehat & cocok untuk poll pembaca.\n' +
        '3. freshness (0–20): Kebaruan berita (makin baru makin tinggi).\n' +
        '4. mediaCoverage (0–20): Jumlah & kredibilitas media yang meliput peristiwa yang sama.\n' +
        '5. categoryFit (0–15): Tingkat kesesuaian dengan kategori yang sudah ditetapkan dari feed.\n' +
        'Total skor = jumlah 5 komponen (0–100).\n' +
        'Tandai flag secara akurat:\n' +
        '- isSensitive: bencana alam, duka, korban jiwa, kriminal berat, kekerasan, atau konflik.\n' +
        '- isClickbait: judul sensasional/menggiring tanpa substansi jelas.\n' +
        '- isOpinionOrAdvertorial: opini sepihak, promosi berbayar, atau rilis PR komersial.\n' +
        '- isUnverifiedHoax: rumor media sosial, klaim bombastis tanpa sumber resmi, atau indikasi hoaks.\n' +
        'Turunkan skor drastis (<50) jika isClickbait, isOpinionOrAdvertorial, atau isUnverifiedHoax bernilai true. Berikan alasan skor (reason) 1–2 kalimat bahasa Indonesia yang lugas dan transparan.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          publicImportance: { type: Type.INTEGER },
          discussionPotential: { type: Type.INTEGER },
          freshness: { type: Type.INTEGER },
          mediaCoverage: { type: Type.INTEGER },
          categoryFit: { type: Type.INTEGER },
          categoryValidated: { type: Type.BOOLEAN },
          categoryValidationNote: { type: Type.STRING },
          reason: { type: Type.STRING },
          isSensitive: { type: Type.BOOLEAN },
          isClickbait: { type: Type.BOOLEAN },
          isOpinionOrAdvertorial: { type: Type.BOOLEAN },
          isUnverifiedHoax: { type: Type.BOOLEAN },
        },
        required: [
          'publicImportance',
          'discussionPotential',
          'freshness',
          'mediaCoverage',
          'categoryFit',
          'categoryValidated',
          'categoryValidationNote',
          'reason',
          'isSensitive',
          'isClickbait',
          'isOpinionOrAdvertorial',
          'isUnverifiedHoax',
        ],
      },
    },
  });

  const usage = computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed);
  const raw = JSON.parse((response.text ?? '{}').trim()) as {
    publicImportance?: number;
    discussionPotential?: number;
    freshness?: number;
    mediaCoverage?: number;
    categoryFit?: number;
    categoryValidated?: boolean;
    categoryValidationNote?: string;
    reason?: string;
    isSensitive?: boolean;
    isClickbait?: boolean;
    isOpinionOrAdvertorial?: boolean;
    isUnverifiedHoax?: boolean;
  };

  return normalizeClusterScoreRaw(raw, input.defaultCategory, usage);
}

function normalizeClusterScoreRaw(
  raw: {
    publicImportance?: number;
    discussionPotential?: number;
    freshness?: number;
    mediaCoverage?: number;
    categoryFit?: number;
    categoryValidated?: boolean;
    categoryValidationNote?: string;
    reason?: string;
    isSensitive?: boolean;
    isClickbait?: boolean;
    isOpinionOrAdvertorial?: boolean;
    isUnverifiedHoax?: boolean;
  },
  assignedCategory: SourcingCategoryId,
  usage: TokenCostRecord
): ClusterAiScoreOutput {
  const clamp = (val: unknown, max: number) =>
    Math.max(0, Math.min(max, Math.round(Number(val) || 0)));

  const breakdown: ClusterScoreBreakdown = {
    publicImportance: clamp(raw.publicImportance, 25),
    discussionPotential: clamp(raw.discussionPotential, 20),
    freshness: clamp(raw.freshness, 20),
    mediaCoverage: clamp(raw.mediaCoverage, 20),
    categoryFit: clamp(raw.categoryFit, 15),
  };

  const flags: ClusterAiFlags = {
    isSensitive: Boolean(raw.isSensitive),
    isClickbait: Boolean(raw.isClickbait),
    isOpinionOrAdvertorial: Boolean(raw.isOpinionOrAdvertorial),
    isUnverifiedHoax: Boolean(raw.isUnverifiedHoax),
  };

  let score =
    breakdown.publicImportance +
    breakdown.discussionPotential +
    breakdown.freshness +
    breakdown.mediaCoverage +
    breakdown.categoryFit;

  if (flags.isUnverifiedHoax) {
    score = Math.min(score, 35);
  } else if (flags.isOpinionOrAdvertorial || flags.isClickbait) {
    score = Math.min(score, 58);
  }

  const categoryValidated = raw.categoryValidated !== false;
  const noteStr =
    typeof raw.categoryValidationNote === 'string' && raw.categoryValidationNote.trim().length > 0
      ? raw.categoryValidationNote.trim().slice(0, 160)
      : null;

  return {
    score: Math.max(0, Math.min(100, score)),
    breakdown,
    // Always preserve feed-assigned category; AI validates rather than reclassifying from scratch
    category: assignedCategory,
    categoryValidated,
    categoryValidationNote: categoryValidated ? null : noteStr || `Perlu cek kesesuaian kategori ${assignedCategory}.`,
    reason:
      typeof raw.reason === 'string' && raw.reason.trim().length > 0
        ? raw.reason.trim().slice(0, 320)
        : 'Dinilai berdasarkan relevansi publik Indonesia, kebaruan, dan cakupan media.',
    flags,
    usage,
  };
}

/**
 * Quota-saving batched scoring: evaluates multiple story clusters in ONE single
 * gemini-3.1-flash-lite request instead of N separate API calls.
 * AI validates the pre-assigned feed category rather than reclassifying from scratch.
 */
export async function scoreStoryClustersBatchWithAi(input: {
  clusters: Array<{
    clusterId: string;
    canonicalTitle: string;
    defaultCategory: SourcingCategoryId;
    matchedKeywords?: string[];
    sources: Array<{
      sourceName: string;
      trustWeight: number;
      title: string;
      snippet: string;
      publishedAt: string;
    }>;
  }>;
  recentRejections: SourcingRejectionFeedback[];
  usdToIdr?: number;
}): Promise<{
  results: Record<string, ClusterAiScoreOutput>;
  totalUsage: TokenCostRecord;
}> {
  if (input.clusters.length === 0) {
    return {
      results: {},
      totalUsage: {
        promptTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        estimatedUsd: 0,
        estimatedIdr: 0,
        callsCount: 0,
      },
    };
  }

  const ai = getGeminiClient();

  const rejectionContext =
    input.recentRejections.length > 0
      ? `\n\nRiwayat penolakan redaksi terbaru (turunkan skor jika pola serupa muncul):\n${input.recentRejections
          .slice(0, 6)
          .map((r) => `- [${r.category}] "${r.title}" ditolak karena: ${r.reason}`)
          .join('\n')}`
      : '';

  const clusterBlocks = input.clusters
    .map((cl, idx) => {
      const hoursAgoList = cl.sources.map((s) => {
        const ms = Date.now() - new Date(s.publishedAt).getTime();
        return Number.isFinite(ms) && ms >= 0 ? Math.max(0, Math.round(ms / 3600_000)) : 2;
      });
      const freshestHours = hoursAgoList.length > 0 ? Math.min(...hoursAgoList) : 1;
      const srcSummary = cl.sources
        .slice(0, 4)
        .map(
          (s) =>
            `  - ${s.sourceName} (bobot ${s.trustWeight}/5): "${s.title}"${s.snippet ? ` — ${s.snippet.slice(0, 140)}` : ''}`
        )
        .join('\n');
      const kwSummary =
        cl.matchedKeywords && cl.matchedKeywords.length > 0
          ? ` | KeywordCocok=[${cl.matchedKeywords.slice(0, 4).join(', ')}]`
          : '';
      return `[Cluster ${idx + 1}] clusterId="${cl.clusterId}" | KategoriFeed=${cl.defaultCategory}${kwSummary} | Media=${cl.sources.length} | Umur=~${freshestHours} jam lalu\nJudul: ${cl.canonicalTitle}\nSumber:\n${srcSummary}`;
    })
    .join('\n\n');

  const { response, modelUsed } = await generateContentWithRetry(ai, {
    model: LIGHTWEIGHT_MODEL,
    contents: `Nilai dan validasi kategori untuk semua cluster berita berikut, kembalikan satu entry per clusterId:\n\n${clusterBlocks}${rejectionContext}`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction:
        'Kamu adalah kurator berita senior di platform berita Indonesia "Kurioz" (audiens 18–40 tahun). Setiap cluster SUDAH diberi kategori dari feed sumbernya (Teknologi, Ekonomi, Politik, Kesehatan, Olahraga, Hiburan, Gaya Hidup, Sains). Tugasmu HANYA MEMVALIDASI apakah berita cocok dengan KategoriFeed tersebut (categoryValidated=true jika sesuai, false jika melenceng beserta categoryValidationNote singkat), BUKAN mengklasifikasi ulang dari nol. Nilai setiap cluster dengan skor objektif 0–100 berdasarkan 5 komponen:\n' +
        '1. publicImportance (0–25): Pentingnya dampak bagi publik Indonesia sehari-hari.\n' +
        '2. discussionPotential (0–20): Daya tarik diskusi sehat & cocok untuk poll pembaca.\n' +
        '3. freshness (0–20): Kebaruan berita.\n' +
        '4. mediaCoverage (0–20): Jumlah & kredibilitas media yang meliput.\n' +
        '5. categoryFit (0–15): Kesesuaian dengan KategoriFeed yang ditetapkan.\n' +
        'Tandai flag isSensitive, isClickbait, isOpinionOrAdvertorial, isUnverifiedHoax dengan akurat. Turunkan skor (<50) jika clickbait/opini/hoaks. Berikan alasan (reason) 1 kalimat lugas per cluster.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                clusterId: { type: Type.STRING },
                publicImportance: { type: Type.INTEGER },
                discussionPotential: { type: Type.INTEGER },
                freshness: { type: Type.INTEGER },
                mediaCoverage: { type: Type.INTEGER },
                categoryFit: { type: Type.INTEGER },
                categoryValidated: { type: Type.BOOLEAN },
                categoryValidationNote: { type: Type.STRING },
                reason: { type: Type.STRING },
                isSensitive: { type: Type.BOOLEAN },
                isClickbait: { type: Type.BOOLEAN },
                isOpinionOrAdvertorial: { type: Type.BOOLEAN },
                isUnverifiedHoax: { type: Type.BOOLEAN },
              },
              required: [
                'clusterId',
                'publicImportance',
                'discussionPotential',
                'freshness',
                'mediaCoverage',
                'categoryFit',
                'categoryValidated',
                'categoryValidationNote',
                'reason',
                'isSensitive',
                'isClickbait',
                'isOpinionOrAdvertorial',
                'isUnverifiedHoax',
              ],
            },
          },
        },
        required: ['items'],
      },
    },
  });

  const totalUsage = computeUsageCost(response.usageMetadata, input.usdToIdr, modelUsed);
  const parsed = JSON.parse((response.text ?? '{"items":[]}').trim()) as {
    items?: Array<{
      clusterId?: string;
      publicImportance?: number;
      discussionPotential?: number;
      freshness?: number;
      mediaCoverage?: number;
      categoryFit?: number;
      categoryValidated?: boolean;
      categoryValidationNote?: string;
      reason?: string;
      isSensitive?: boolean;
      isClickbait?: boolean;
      isOpinionOrAdvertorial?: boolean;
      isUnverifiedHoax?: boolean;
    }>;
  };

  const count = Math.max(1, input.clusters.length);
  const perClusterUsage: TokenCostRecord = {
    promptTokens: Math.round(totalUsage.promptTokens / count),
    outputTokens: Math.round(totalUsage.outputTokens / count),
    totalTokens: Math.round(totalUsage.totalTokens / count),
    estimatedUsd: Number((totalUsage.estimatedUsd / count).toFixed(6)),
    estimatedIdr: Math.max(1, Math.round(totalUsage.estimatedIdr / count)),
    callsCount: 1,
  };

  const byId = new Map<string, (typeof input.clusters)[number]>();
  for (const cl of input.clusters) byId.set(cl.clusterId, cl);

  const results: Record<string, ClusterAiScoreOutput> = {};
  for (const item of parsed.items ?? []) {
    const cid = typeof item.clusterId === 'string' ? item.clusterId : '';
    const ref = byId.get(cid);
    if (!ref) continue;
    results[cid] = normalizeClusterScoreRaw(item, ref.defaultCategory, perClusterUsage);
  }

  return { results, totalUsage };
}

// ============================================================================
// INSTAGRAM CAROUSEL MANUAL CURATION PIPELINE + PROGRAMMATIC FACT-CHECKER
// ============================================================================

const COMMON_INDONESIAN_STOP_CAPS = new Set([
  'Yang', 'Dan', 'Di', 'Ke', 'Dari', 'Ini', 'Itu', 'Untuk', 'Dengan', 'Pada', 'Sebagai',
  'Atau', 'Juga', 'Bisa', 'Akan', 'Sudah', 'Belum', 'Tidak', 'Bukan', 'Karena', 'Jika',
  'Kalau', 'Saat', 'Ketika', 'Namun', 'Tetapi', 'Tapi', 'Sementara', 'Selain', 'Hingga',
  'Sampai', 'Agar', 'Supaya', 'Meski', 'Meskipun', 'Dalam', 'Oleh', 'Para', 'Semua',
  'Banyak', 'Beberapa', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Kamu', 'Kita', 'Kami',
  'Mereka', 'Apa', 'Siapa', 'Kapan', 'Kenapa', 'Mengapa', 'Bagaimana', 'Berapa', 'Apakah',
  'Menurut', 'Berdasarkan', 'Melalui', 'Setelah', 'Sebelum', 'Selama', 'Tanpa', 'Antara',
  'Dampak', 'Dampaknya', 'Angka', 'Fakta', 'Dua', 'Sisi', 'Penting', 'Terbaru', 'Baru',
  'Pemerintah', 'Masyarakat', 'Warga', 'Publik', 'Pengguna', 'Pembaca', 'Disarikan',
  'Perlu', 'Ada', 'Jadi', 'Harus', 'Masih', 'Mulai', 'Terkait', 'Lebih', 'Sangat',
  'Cukup', 'Hanya', 'Saja', 'Justru', 'Malah', 'Sebab', 'Akibat', 'Hasil', 'Data',
  'Setuju', 'Ragu', 'Yakin', 'Bantu', 'Paham', 'Kurioz', 'Slide', 'Intinya',
]);

function normalizeTextForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'`’‘]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeNumberToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^rp\.?/, '')
    .replace(/\.(\d{3})(?=\D|$)/g, '$1')
    .replace(/,/g, '.');
}

/**
 * Checks EVERY number and proper name found in generated Kurioz fields against the
 * extracted Instagram source text + caption. Any token missing from the source is
 * returned with foundInSource: false so Admin Review marks it RED.
 */
export function runProgrammaticFactCheck(
  extractedSourceText: string,
  generated: {
    title: string;
    intinya: string[];
    carouselSlides: AdminCarouselSlide[];
    paragraphs: string[];
    whyImportant: string;
    poll?: AdminArticlePoll | null;
  }
): AutoFactCheckItem[] {
  const sourceRaw = extractedSourceText || '';
  const sourceLower = normalizeTextForComparison(sourceRaw);
  const sourceCompactNumbers = sourceLower.replace(/(\d)[.,](?=\d{3}(?:\D|$))/g, '$1');

  const sections: Array<{ location: string; text: string }> = [
    { location: 'Judul', text: generated.title || '' },
    ...generated.intinya.map((b, idx) => ({ location: `Intinya #${idx + 1}`, text: b || '' })),
    ...generated.carouselSlides.map((s, idx) => ({
      location: `Slide ${idx + 1}`,
      text: [s.heading, s.caption, ...(s.bullets ?? [])].filter(Boolean).join(' '),
    })),
    ...generated.paragraphs.map((p, idx) => ({ location: `Paragraf ${idx + 1}`, text: p || '' })),
    { location: 'Kenapa Penting', text: generated.whyImportant || '' },
  ];

  if (generated.poll) {
    sections.push({
      location: 'Polling',
      text: [generated.poll.question, ...generated.poll.options.map((o) => o.label)].join(' '),
    });
  }

  const seen = new Set<string>();
  const results: AutoFactCheckItem[] = [];

  const numberRegex =
    /(?:Rp\.?\s*\d[\d.,]*(?:\s*(?:ribu|juta|miliar|milyar|triliun|rb|jt|m|t))?|\d+(?:[.,]\d+)?\s*(?:%|persen|ribu|juta|miliar|milyar|triliun|tahun|bulan|hari|jam|menit|km|kg|gw|mw|usd|dolar)?)/gi;

  // Proper names: multi-word Title Case OR all-caps acronyms (2-6 letters) OR mid-sentence capitalized names
  const properNameRegex =
    /\b(?:[A-Z]{2,6}|[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){1,3})\b/g;

  for (const sec of sections) {
    const text = sec.text.trim();
    if (!text) continue;

    // 1. Check numbers
    const numMatches = text.match(numberRegex) ?? [];
    for (const rawMatch of numMatches) {
      const cleaned = rawMatch.trim();
      if (!/\d/.test(cleaned)) continue;
      // Skip trivial single-digit ordinals inside slide labels
      if (/^[1-3]$/.test(cleaned)) continue;
      const key = `num:${cleaned.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const digitsOnly = cleaned.match(/\d+(?:[.,]\d+)?/)?.[0] ?? cleaned;
      const normNum = normalizeNumberToken(digitsOnly);
      const compactNum = digitsOnly.replace(/[.,]/g, '');

      const found =
        sourceLower.includes(cleaned.toLowerCase()) ||
        sourceLower.includes(digitsOnly.toLowerCase()) ||
        sourceCompactNumbers.includes(normNum) ||
        (compactNum.length >= 2 && sourceCompactNumbers.includes(compactNum));

      results.push({
        token: cleaned,
        kind: 'angka',
        location: sec.location,
        foundInSource: found,
      });
    }

    // 2. Check proper names & acronyms
    const nameMatches = text.match(properNameRegex) ?? [];
    for (const rawName of nameMatches) {
      const cleaned = rawName.trim();
      if (cleaned.length < 2) continue;
      if (COMMON_INDONESIAN_STOP_CAPS.has(cleaned)) continue;
      // Ignore pure Roman numerals or generic words
      if (/^(RP|ID|IG|AI|TV|OK|YA|NO)$/i.test(cleaned)) continue;
      // Filter multi-word matches where every word is a stopword
      const words = cleaned.split(/\s+/);
      if (words.every((w) => COMMON_INDONESIAN_STOP_CAPS.has(w))) continue;

      const key = `name:${cleaned.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const found =
        sourceLower.includes(cleaned.toLowerCase()) ||
        (words.length > 1 && words.every((w) => sourceLower.includes(w.toLowerCase())));

      results.push({
        token: cleaned,
        kind: 'nama',
        location: sec.location,
        foundInSource: found,
      });
    }
  }

  // Sort unverified (RED) items first so admin spots them immediately
  results.sort((a, b) => Number(a.foundInSource) - Number(b.foundInSource));
  return results.slice(0, 60);
}

/**
 * Detects any sequence of >5 consecutive words (>5 means 6+ words) copied verbatim
 * from the source text into the generated Kurioz copy.
 */
export function detectCopiedPhrasesOver5Words(
  sourceText: string,
  generatedText: string
): string[] {
  const tokenize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const srcWords = tokenize(sourceText);
  const genWords = tokenize(generatedText);
  if (srcWords.length < 6 || genWords.length < 6) return [];

  const src6Grams = new Set<string>();
  for (let i = 0; i <= srcWords.length - 6; i += 1) {
    src6Grams.add(srcWords.slice(i, i + 6).join(' '));
  }

  const matches: string[] = [];
  let i = 0;
  while (i <= genWords.length - 6) {
    const gram = genWords.slice(i, i + 6).join(' ');
    if (src6Grams.has(gram)) {
      let end = i + 6;
      while (
        end < genWords.length &&
        src6Grams.has(genWords.slice(end - 5, end + 1).join(' '))
      ) {
        end += 1;
      }
      const phrase = genWords.slice(i, end).join(' ');
      if (!matches.includes(phrase)) {
        matches.push(phrase);
      }
      i = end;
    } else {
      i += 1;
    }
  }
  return matches.slice(0, 12);
}

export interface InstagramAiPipelineInput {
  screenshots: Array<{ mimeType: string; base64: string }>;
  caption: string;
  accountHandle: string;
  postUrl: string;
  selectedCategory: EditorialCategory;
  factCheckUrl?: string | null;
  existingExtractedText?: string;
  usdToIdr?: number;
}

export interface InstagramAiPipelineResult {
  title: string;
  editorialCategory: EditorialCategory;
  suggestedCategory: EditorialCategory;
  coreCategory: CoreCategoryId;
  tags: string[];
  readMinutes: number;
  intinya: [string, string, string];
  whyImportant: string;
  paragraphs: string[];
  carouselSlides: AdminCarouselSlide[];
  isSensitive: boolean;
  poll: AdminArticlePoll;
  extractedSlides: ExtractedSlideText[];
  extractedText: string;
  extractedFacts: ExtractedCoreFacts;
  autoFactCheck: AutoFactCheckItem[];
  copiedPhrasesOver5Words: string[];
  missingFields: string[];
  usage: TokenCostRecord;
}

function clampChars(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const cut = clean.slice(0, maxChars - 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) : cut).trim();
}

export async function processInstagramCarouselWithAi(
  input: InstagramAiPipelineInput
): Promise<InstagramAiPipelineResult> {
  const ai = getGeminiClient();
  const usdToIdr = input.usdToIdr ?? DEFAULT_USD_TO_IDR;
  const handle = normalizeInstagramHandle(input.accountHandle) || '@sumber';
  const selectedEditorialCat = resolveEditorialCategory(input.selectedCategory);
  const factsOnly = isFactsOnlyCategory(selectedEditorialCat);
  const lib = getFixedCategoryIllustration(selectedEditorialCat);

  let totalUsage: TokenCostRecord = {
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedUsd: 0,
    estimatedIdr: 0,
    callsCount: 0,
  };

  // -------- STEP 1: EXTRACT TEXT FROM SCREENSHOTS (IN ORDER) + CAPTION --------
  let extractedSlides: ExtractedSlideText[] = [];
  let extractedFacts: ExtractedCoreFacts = {
    who: '',
    what: '',
    when: '',
    where: '',
    keyNumbers: [],
    whyImportant: '',
  };
  let suggestedCategory: EditorialCategory = selectedEditorialCat;

  const captionClean = (input.caption || '').trim();
  const hasScreenshots = input.screenshots.length > 0;
  const hasExistingExtracted = Boolean(input.existingExtractedText?.trim());

  if (hasScreenshots) {
    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [
      {
        text: `Kamu adalah asisten ekstraksi teks dan identifikasi fakta untuk redaksi berita Indonesia Kurioz.
Tugasmu:
1. Transkripsikan teks dari SETIAP screenshot slide carousel Instagram terlampir secara berurutan (Slide 1, Slide 2, dst. sesuai urutan gambar yang diberikan). JANGAN menebak atau menambah teks yang tidak tertulis di gambar.
2. Gabungkan dengan caption post Instagram (jika ada) untuk mengidentifikasi fakta inti: siapa (who), apa (what), kapan (when), di mana (where), angka penting (keyNumbers), dan kenapa penting (whyImportant). Jika suatu elemen tidak tertulis di sumber, kosongkan string-nya ("").
3. Sarankan 1 kategori paling cocok dari daftar persis ini: ${EDITORIAL_CATEGORIES.join(', ')}.

Sumber Instagram: ${handle}
Link post: ${input.postUrl}
Caption post Instagram:
${captionClean || '(tidak ada caption ditempel)'}`,
      },
    ];

    input.screenshots.forEach((shot, idx) => {
      parts.push({ text: `--- SCREENSHOT SLIDE ${idx + 1} ---` });
      parts.push({
        inlineData: {
          mimeType: shot.mimeType,
          data: shot.base64,
        },
      });
    });

    const { response: ocrResp, modelUsed: ocrModel } = await generateContentWithRetry(ai, {
      model: REWRITE_MODEL,
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            slides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  slideNumber: { type: Type.INTEGER },
                  text: { type: Type.STRING },
                },
                required: ['slideNumber', 'text'],
              },
            },
            facts: {
              type: Type.OBJECT,
              properties: {
                who: { type: Type.STRING },
                what: { type: Type.STRING },
                when: { type: Type.STRING },
                where: { type: Type.STRING },
                keyNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
                whyImportant: { type: Type.STRING },
              },
              required: ['who', 'what', 'when', 'where', 'keyNumbers', 'whyImportant'],
            },
            suggestedCategory: { type: Type.STRING },
          },
          required: ['slides', 'facts', 'suggestedCategory'],
        },
      },
    });

    totalUsage = mergeTokenUsage(totalUsage, computeUsageCost(ocrResp.usageMetadata, usdToIdr, ocrModel));
    const parsedOcr = JSON.parse(ocrResp.text || '{}') as {
      slides?: Array<{ slideNumber?: number; text?: string }>;
      facts?: Partial<ExtractedCoreFacts>;
      suggestedCategory?: string;
    };

    extractedSlides = (parsedOcr.slides ?? []).map((s, i) => ({
      slideNumber: Number(s.slideNumber) || i + 1,
      text: String(s.text || '').trim(),
    }));
    if (parsedOcr.facts) {
      extractedFacts = {
        who: String(parsedOcr.facts.who || '').trim(),
        what: String(parsedOcr.facts.what || '').trim(),
        when: String(parsedOcr.facts.when || '').trim(),
        where: String(parsedOcr.facts.where || '').trim(),
        keyNumbers: Array.isArray(parsedOcr.facts.keyNumbers)
          ? parsedOcr.facts.keyNumbers.map((n) => String(n).trim()).filter(Boolean)
          : [],
        whyImportant: String(parsedOcr.facts.whyImportant || '').trim(),
      };
    }
    if (isValidEditorialCategory(parsedOcr.suggestedCategory)) {
      suggestedCategory = parsedOcr.suggestedCategory;
    }
  } else if (captionClean || hasExistingExtracted) {
    // Text-only extraction (when admin provided caption or regenerating from previously extracted text)
    const rawText = [input.existingExtractedText?.trim(), captionClean]
      .filter(Boolean)
      .join('\n\n');
    const { response: factsResp, modelUsed: factsModel } = await generateContentWithRetry(ai, {
      model: REWRITE_MODEL,
      contents: `Ekstrak fakta inti dari teks post Instagram berikut (jangan mengarang, kosongkan jika tidak ada) dan sarankan 1 kategori dari: ${EDITORIAL_CATEGORIES.join(', ')}.

Teks sumber (${handle}):
${rawText}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            facts: {
              type: Type.OBJECT,
              properties: {
                who: { type: Type.STRING },
                what: { type: Type.STRING },
                when: { type: Type.STRING },
                where: { type: Type.STRING },
                keyNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
                whyImportant: { type: Type.STRING },
              },
              required: ['who', 'what', 'when', 'where', 'keyNumbers', 'whyImportant'],
            },
            suggestedCategory: { type: Type.STRING },
          },
          required: ['facts', 'suggestedCategory'],
        },
      },
    });
    totalUsage = mergeTokenUsage(
      totalUsage,
      computeUsageCost(factsResp.usageMetadata, usdToIdr, factsModel)
    );
    const parsedFacts = JSON.parse(factsResp.text || '{}') as {
      facts?: Partial<ExtractedCoreFacts>;
      suggestedCategory?: string;
    };
    if (parsedFacts.facts) {
      extractedFacts = {
        who: String(parsedFacts.facts.who || '').trim(),
        what: String(parsedFacts.facts.what || '').trim(),
        when: String(parsedFacts.facts.when || '').trim(),
        where: String(parsedFacts.facts.where || '').trim(),
        keyNumbers: Array.isArray(parsedFacts.facts.keyNumbers)
          ? parsedFacts.facts.keyNumbers.map((n) => String(n).trim()).filter(Boolean)
          : [],
        whyImportant: String(parsedFacts.facts.whyImportant || '').trim(),
      };
    }
    if (isValidEditorialCategory(parsedFacts.suggestedCategory)) {
      suggestedCategory = parsedFacts.suggestedCategory;
    }
  }

  const combinedSlideText = extractedSlides
    .map((s) => `[Slide ${s.slideNumber}] ${s.text}`)
    .join('\n');
  const extractedText = [
    combinedSlideText || input.existingExtractedText?.trim() || '',
    captionClean ? `[Caption] ${captionClean}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  if (!extractedText) {
    throw new Error(
      'Tidak ada teks yang berhasil diekstrak dari screenshot maupun caption. Unggah screenshot slide yang jelas atau tempel caption post.'
    );
  }

  // -------- STEP 2: STRICT KURIOZ REWRITE (SIMPLE SMP INDONESIAN, ZERO HALLUCINATION) --------
  const rewritePrompt = `Kamu adalah editor redaksi Kurioz yang menyarikan berita untuk pembaca Indonesia umum dengan bahasa sederhana (setara siswa SMP).

ATURAN WAJIB & KETAT (LANGGAR = GAGAL):
1. SUMBER TUNGGAL: Semua fakta, angka, tanggal, kutipan, dan nama HANYA boleh berasal dari TEKS SUMBER di bawah. DILARANG mengarang fakta/angka/nama baru.
2. TULIS ULANG 100% DENGAN KALIMAT SENDIRI: DILARANG menyalin kalimat dari sumber lebih dari 5 kata berturut-turut. Parafrase dengan kalimat pendek dan jelas.
3. JANGAN PAKAI KALIMAT TEMPLATE: Jika teks sumber tidak memuat data untuk suatu bagian (misalnya tidak ada info dampak ke pembaca, tidak ada data untuk slide 3, atau tidak cukup info untuk "Kenapa ini penting"), KOSONGKAN string-nya ("") dan masukkan nama field ke array "missingFields" (misal: "slide2", "slide3", "whyImportant", "paragraphs").
4. KATEGORI DIPILIH ADMIN: "${selectedEditorialCat}"
${
  factsOnly
    ? '5. ATURAN KHUSUS KATEGORI KESEHATAN / EKONOMI & KEUANGAN: DILARANG KERAS menulis saran, tips, rekomendasi, atau anjuran tindakan ("sebaiknya...", "kamu bisa...", "coba..."). Tulis HANYA FAKTA dari sumber!'
    : '5. Pastikan tetap faktual dan netral.'
}

SPESIFIKASI OUTPUT:
- title: Judul berita maks. 12 kata, lugas, TANPA clickbait.
- intinya: Tepat 2 poin ringkasan inti (masing-masing maks. 90 karakter). Jangan masukkan bullet ke-3.
- coverHook: Kalimat pemancing pendek untuk Slide 1 Cover, maks. 8 kata.
- slide2:
  * Utamakan tipe "B" ("Dampaknya ke kamu"), isi maks. 18 kata (heading maks. 8 kata, caption maks. 18 kata).
  * Jika di sumber TIDAK ada info dampak ke pembaca, GANTI tipe slide 2 ke salah satu dari "G" (Angka penting), "I" (Dua sisi), "A" (Kenapa terjadi), atau "H" (Apa selanjutnya) yang datanya benar-benar ada di sumber.
  * Jika tetap tidak ada data, kosongkan heading="" dan caption="" lalu masukkan "slide2" ke missingFields.
- slide3:
  * Pilih 1 tipe berbeda dari slide2 dari daftar ini SAJA: "G" (Angka penting), "I" (Dua sisi), "A" (Kenapa terjadi), "H" (Apa selanjutnya).
  * Isi maks. 18 kata di "caption" ATAU maks. 3 poin sangat pendek di "bullets" (total maks. 18 kata).
  * Slide 2 dan Slide 3 DILARANG mengulang kalimat yang sama dengan 2 bullet "intinya"!
  * Jika tidak ada data, kosongkan dan masukkan "slide3" ke missingFields.
- paragraphs: Isi artikel lengkap versi sederhana (target 200–400 kata, dibagi 3–5 paragraf pendek). Jika sumber terlalu singkat untuk 200 kata tanpa mengarang, tulis hanya fakta yang ada dan masukkan "paragraphs" ke missingFields.
- whyImportant: Bagian "Kenapa ini penting buat kamu?", 1–2 kalimat singkat. Jika tidak ada data di sumber, kosongkan "" dan masukkan "whyImportant" ke missingFields.
- poll: 1 pertanyaan polling yang SPESIFIK tentang topik berita ini (DILARANG pertanyaan generik seperti "Seberapa relevan", "Bagaimana pendapatmu soal berita ini", atau "Setujukah kamu?"). Berikan 2 atau 3 opsi jawaban, masing-masing opsi MAKS. 12 KARAKTER (contoh: "Naik aja", "Tahan dulu", "Cari alternatif").
- isSensitive: true jika berita menyangkut tragedi, korban jiwa, bencana berat, kekerasan, atau konflik sensitif.
- tags: 3–5 kata kunci huruf kecil yang relevan dengan fakta sumber.

TEKS SUMBER (dari ${handle}):
${extractedText}

FAKTA INTI TERIDENTIFIKASI:
${JSON.stringify(extractedFacts)}
`;

  const { response: rewriteResp, modelUsed: rewriteModel } = await generateContentWithRetry(ai, {
    model: REWRITE_MODEL,
    contents: rewritePrompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          intinya: { type: Type.ARRAY, items: { type: Type.STRING } },
          coverHook: { type: Type.STRING },
          slide2: {
            type: Type.OBJECT,
            properties: {
              slideType: { type: Type.STRING },
              heading: { type: Type.STRING },
              caption: { type: Type.STRING },
            },
            required: ['slideType', 'heading', 'caption'],
          },
          slide3: {
            type: Type.OBJECT,
            properties: {
              slideType: { type: Type.STRING },
              heading: { type: Type.STRING },
              caption: { type: Type.STRING },
              bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['slideType', 'heading', 'caption', 'bullets'],
          },
          paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
          whyImportant: { type: Type.STRING },
          poll: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['question', 'options'],
          },
          isSensitive: { type: Type.BOOLEAN },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'title',
          'intinya',
          'coverHook',
          'slide2',
          'slide3',
          'paragraphs',
          'whyImportant',
          'poll',
          'isSensitive',
          'tags',
          'missingFields',
        ],
      },
    },
  });

  totalUsage = mergeTokenUsage(
    totalUsage,
    computeUsageCost(rewriteResp.usageMetadata, usdToIdr, rewriteModel)
  );

  const raw = JSON.parse(rewriteResp.text || '{}') as {
    title?: string;
    intinya?: string[];
    coverHook?: string;
    slide2?: { slideType?: string; heading?: string; caption?: string };
    slide3?: { slideType?: string; heading?: string; caption?: string; bullets?: string[] };
    paragraphs?: string[];
    whyImportant?: string;
    poll?: { question?: string; options?: string[] };
    isSensitive?: boolean;
    tags?: string[];
    missingFields?: string[];
  };

  const title = clampWords(String(raw.title || '').trim(), 12);
  const rawIntinya = Array.isArray(raw.intinya)
    ? raw.intinya.map((b) => clampChars(String(b || ''), 90)).filter(Boolean)
    : [];
  const intinya: [string, string, string] = [
    rawIntinya[0] || '',
    rawIntinya[1] || '',
    '', // Kurioz Instagram format uses strictly 2 Intinya bullets
  ];

  const paragraphs = Array.isArray(raw.paragraphs)
    ? raw.paragraphs.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  const whyImportant = String(raw.whyImportant || '').trim();
  const isSensitive = Boolean(raw.isSensitive);
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean).slice(0, 6)
    : [];

  const ALLOWED_SLIDE2_TYPES: SlideBankTypeCode[] = ['B', 'G', 'I', 'A', 'H'];
  const ALLOWED_SLIDE3_TYPES: SlideBankTypeCode[] = ['G', 'I', 'A', 'H'];

  const rawS2Code = String(raw.slide2?.slideType || 'B').trim().toUpperCase() as SlideBankTypeCode;
  const s2Code: SlideBankTypeCode = ALLOWED_SLIDE2_TYPES.includes(rawS2Code) ? rawS2Code : 'B';
  const rawS3Code = String(raw.slide3?.slideType || 'G').trim().toUpperCase() as SlideBankTypeCode;
  const s3Code: SlideBankTypeCode = ALLOWED_SLIDE3_TYPES.includes(rawS3Code) ? rawS3Code : 'G';

  const s2Heading = clampWords(String(raw.slide2?.heading || '').trim(), 8);
  const s2Caption = clampWords(String(raw.slide2?.caption || '').trim(), 18);
  const s3Heading = clampWords(String(raw.slide3?.heading || '').trim(), 8);
  const s3Bullets = Array.isArray(raw.slide3?.bullets)
    ? raw.slide3.bullets.map((b) => String(b || '').trim()).filter(Boolean).slice(0, 3)
    : [];
  const s3Caption = s3Bullets.length > 0 ? '' : clampWords(String(raw.slide3?.caption || '').trim(), 18);

  const coverHook = clampWords(String(raw.coverHook || title || '').trim(), 8);

  const carouselSlides = buildArticleCarouselSlides({
    title: title || coverHook,
    imageUrl: lib.illustrationUrl,
    category: lib.coreCategory,
    editorialCategory: selectedEditorialCat,
    tags,
    sourceName: handle,
    shortName: handle,
    whyImportant,
    intinya,
    paragraphs,
    isSensitive,
    carouselSlides: [
      {
        role: 'cover',
        badge: selectedEditorialCat,
        heading: coverHook,
        caption: `Sumber: ${handle}`,
        creditLabel: `Sumber: ${handle}`,
        imageUrl: lib.illustrationUrl,
        needsAdminInput: !coverHook,
      },
      {
        role: 'content',
        slideType: s2Code,
        badge: SLIDE_BANK[s2Code].label,
        heading: s2Heading,
        caption: s2Caption,
        needsAdminInput: !s2Caption,
      },
      {
        role: 'content',
        slideType: s3Code,
        badge: SLIDE_BANK[s3Code].label,
        heading: s3Heading,
        caption: s3Caption,
        ...(s3Bullets.length > 0 ? { bullets: s3Bullets } : {}),
        needsAdminInput: !s3Caption && s3Bullets.length === 0,
      },
    ],
  });

  const pollQuestion = String(raw.poll?.question || '').trim();
  const pollOptionLabels = Array.isArray(raw.poll?.options)
    ? raw.poll.options
        .map((o) => clampChars(String(o || ''), 12))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const poll: AdminArticlePoll = {
    question: pollQuestion,
    format: 'chips',
    kind: isSensitive ? 'helpful' : 'opinion',
    options: pollOptionLabels.map((label, idx) => ({
      id: `opt-${idx + 1}`,
      label,
      initialVotes: 0,
    })),
  };

  const missingSet = new Set<string>(
    Array.isArray(raw.missingFields)
      ? raw.missingFields.map((f) => String(f || '').trim()).filter(Boolean)
      : []
  );
  if (!title) missingSet.add('title');
  if (!intinya[0] || !intinya[1]) missingSet.add('intinya');
  if (carouselSlides[1]?.needsAdminInput) missingSet.add('slide2');
  if (carouselSlides[2]?.needsAdminInput) missingSet.add('slide3');
  if (!whyImportant) missingSet.add('whyImportant');
  if (paragraphs.length === 0) missingSet.add('paragraphs');
  if (!poll.question || poll.options.length < 2) missingSet.add('poll');

  // Programmatic Fact-Check & >5-word verbatim copy check
  const autoFactCheck = runProgrammaticFactCheck(extractedText, {
    title,
    intinya: intinya.filter(Boolean),
    carouselSlides,
    paragraphs,
    whyImportant,
    poll,
  });

  const generatedAllText = [
    title,
    ...intinya,
    ...carouselSlides.flatMap((s) => [s.heading, s.caption, ...(s.bullets ?? [])]),
    ...paragraphs,
    whyImportant,
    poll.question,
  ]
    .filter(Boolean)
    .join(' ');

  const copiedPhrasesOver5Words = detectCopiedPhrasesOver5Words(extractedText, generatedAllText);

  const totalWords = paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.min(5, Math.ceil(totalWords / 180)));

  return {
    title,
    editorialCategory: selectedEditorialCat,
    suggestedCategory,
    coreCategory: mapEditorialCategoryToCoreCategory(selectedEditorialCat),
    tags,
    readMinutes,
    intinya,
    whyImportant,
    paragraphs,
    carouselSlides,
    isSensitive,
    poll,
    extractedSlides,
    extractedText,
    extractedFacts,
    autoFactCheck,
    copiedPhrasesOver5Words,
    missingFields: Array.from(missingSet),
    usage: totalUsage,
  };
}



