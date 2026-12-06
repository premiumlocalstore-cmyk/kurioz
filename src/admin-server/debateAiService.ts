import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  DEFAULT_DEBATE_CATEGORIES,
  INDUSTRY_CATEGORIES,
  MAX_OPTION_LABEL_CHARS,
  MAX_SLIDE_CHARS,
  MAX_SLIDE_POINTS,
  buildSlidesFromResearch,
  checkSlideFits4x3At360px,
  detectIsScaleOptions,
  extractSourceNameAndYear,
  inferIndustryCategory,
  isHomepageOnlyUrl,
  isPlaceholderUrl,
  isTemporaryGroundingUrl,
  normalizeDebateCategory,
  sanitizeSafeHttpUrl,
  stripEmDashes,
  stripEmojisFromText,
  stripLeakedInternalTitleSuffix,
  toSentenceCaseTeamName,
  toSentenceCaseTitle,
  validateDebateCard,
  validateTeamName,
  type BehaviorFollowUpQuestion,
  type DebateCardKind,
  type DebateCardResearch,
  type DebateCarouselSlide,
  type DebatePollOption,
  type IndustryCategory,
  type OptionArgumentItem,
  type ResearchFactItem,
} from '../lib/pollDebateTypes.ts';
import {
  OPTION_ICON_NAMES,
  inferOptionIconName,
  normalizeOptionIconName,
  type OptionIconName,
} from '../lib/optionIconNames.ts';
import { computeTextSimilarity } from '../lib/searchAndCategories.ts';
import { saveMediaAsset } from './db.ts';

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves temporary Gemini Google Search grounding redirect URLs
 * (vertexaisearch.cloud.google.com/grounding-api-redirect/...) to their real destination URL.
 * Never returns a vertexaisearch.cloud.google.com URL — returns '' if unresolved.
 */
async function resolveGroundingRedirectUrl(rawUrl: string | null | undefined): Promise<string> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (!isTemporaryGroundingUrl(trimmed)) {
    const safe = sanitizeSafeHttpUrl(trimmed);
    return safe && !isPlaceholderUrl(safe) ? safe : '';
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const resp = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
      });
      const loc = resp.headers.get('location');
      if (loc) {
        const dest = new URL(loc, parsed.toString());
        if (
          (dest.protocol === 'https:' || dest.protocol === 'http:') &&
          !isTemporaryGroundingUrl(dest.toString()) &&
          !isPlaceholderUrl(dest.toString()) &&
          !isPrivateOrLocalHostname(dest.hostname)
        ) {
          return dest.toString();
        }
      }
      if (
        resp.url &&
        !isTemporaryGroundingUrl(resp.url) &&
        !isPlaceholderUrl(resp.url)
      ) {
        const finalUrl = new URL(resp.url);
        if (!isPrivateOrLocalHostname(finalUrl.hostname)) {
          return finalUrl.toString();
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Unresolved grounding redirect must be discarded rather than stored
  }
  return '';
}

const PRIMARY_TEXT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_TEXT_MODEL = 'gemini-3.1-flash-lite';
const PRIMARY_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const FALLBACK_IMAGE_MODEL = 'gemini-nano-banana-2.1';
export const ESTIMATED_USD_PER_COVER_IMAGE = 0.039;

const COVER_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'poll-covers');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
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

function ensureCoverDir(): void {
  fs.mkdirSync(COVER_UPLOAD_DIR, { recursive: true });
}

function isRetryableGeminiError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err || '');
  const status = (err as { status?: number; code?: number })?.status ?? (err as { code?: number })?.code;
  if (status === 503 || status === 429 || status === 500 || status === 502 || status === 504) {
    return true;
  }
  return /\b(503|429|500|502|504|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|temporarily|ECONNRESET|ETIMEDOUT|fetch failed)\b/i.test(
    raw
  );
}

export function formatFriendlyGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (/\b(503|UNAVAILABLE|high demand|overloaded)\b/i.test(raw)) {
    return 'Server AI Gemini sedang padat sementara (503). Silakan klik "Coba lagi" beberapa detik lagi.';
  }
  if (/\b(429|RESOURCE_EXHAUSTED|quota)\b/i.test(raw)) {
    return 'Kuota permintaan AI sedang penuh sementara (429). Tunggu sebentar lalu klik "Coba lagi".';
  }
  if (/\b(403|PERMISSION_DENIED|API_KEY_INVALID)\b/i.test(raw)) {
    return 'Kunci API Gemini tidak valid atau tidak memiliki izin. Periksa konfigurasi di Settings > Secrets.';
  }
  return raw.length > 220 ? `${raw.slice(0, 217)}...` : raw || 'Permintaan AI gagal diproses.';
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Resilient Gemini caller with exponential backoff + jitter on 503/429 spikes
 * and automatic model fallback when the primary model is experiencing high demand.
 */
async function callGeminiWithRetry<T>(
  models: string[],
  fn: (model: string) => Promise<T>
): Promise<T> {
  let lastErr: unknown = null;
  const delaysMs = [1400, 3200];

  for (let mIdx = 0; mIdx < models.length; mIdx += 1) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 3 : 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await fn(model);
      } catch (err) {
        lastErr = err;
        const retryable = isRetryableGeminiError(err);
        if (!retryable) {
          throw err;
        }
        const isLastAttemptOnModel = attempt === maxAttempts;
        if (!isLastAttemptOnModel) {
          const base = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)];
          const jitter = Math.floor(Math.random() * 600);
          console.warn(
            `[DebateAI] Model ${model} transient error (attempt ${attempt}/${maxAttempts}), retrying in ${base + jitter}ms...`
          );
          await sleep(base + jitter);
        } else if (mIdx < models.length - 1) {
          console.warn(
            `[DebateAI] Model ${model} still unavailable (503/429), switching to fallback ${models[mIdx + 1]}...`
          );
          await sleep(600);
        }
      }
    }
  }

  throw new Error(formatFriendlyGeminiError(lastErr));
}

function extractJsonObjectFromText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  // Strip ```json ... ``` code fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    // Fallback: locate outermost {...}
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('AI mengembalikan format JSON yang tidak valid. Silakan klik "Coba lagi".');
  }
}

function clampWords(text: string, maxWords: number): string {
  const words = stripEmojisFromText(text).split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return words.join(' ');
  return words.slice(0, maxWords).join(' ');
}

function sanitizeCoverSceneDescription(rawScene: string, topic: string): string {
  let scene = stripEmojisFromText(rawScene || '')
    .replace(
      /\b(logo|brand|merek|indomaret|alfamart|starbucks|mcdonald|gojek|grab|shopee|tokopedia|bca|bri|mandiri)\b/gi,
      'local shop'
    )
    .replace(
      /\b(demo|demonstrasi|kecelakaan|bencana|kericuhan|banjir parah|kebakaran|kerusakan)\b/gi,
      'calm everyday street scene'
    )
    .replace(
      /\b(prabowo|jokowi|anies|ganjar|gibran|megawati|presiden|menteri|politisi)\b/gi,
      'ordinary Indonesian adult'
    )
    .trim();

  if (/\b(anak|bocah|balita|siswa sd|sekolah dasar|child|kid)\b/i.test(`${topic} ${scene}`)) {
    scene = `${scene}, viewed from behind or showing only hands and silhouette, no child faces visible`;
  }

  if (!scene || scene.length < 12) {
    scene = `everyday Indonesian scene related to ${stripEmojisFromText(topic)}, warm candid composition without people facing the camera directly`;
  }
  return scene.slice(0, 260);
}

/**
 * Bagian 1c & E photorealistic Indonesian everyday photo prompt template + safety rules.
 */
export function buildPhotorealisticIndonesianPrompt(
  topic: string,
  sceneDescription: string,
  adminNote?: string
): string {
  const safeScene = sanitizeCoverSceneDescription(sceneDescription, topic);
  const noteClause = adminNote?.trim()
    ? ` Additional art direction: ${sanitizeCoverSceneDescription(adminNote.trim(), topic)}.`
    : '';
  return (
    `Photorealistic candid photo, everyday life in Indonesia, ${safeScene}, natural lighting, shallow depth of field, authentic Indonesian setting, warm tones, no text, no logos, no brand names.${noteClause} ` +
    `STRICT EXCLUSIONS: no recognizable public figures or real celebrities, no store signage or readable brand names, no readable license plates or text overlays anywhere in the image, no real-world disasters/accidents/protests/unrest/damage, no close-up faces of children (use back view, hands, or silhouette only), no violence, no sensual content, no religious or political symbols.`
  );
}

export interface AiGeneratedDebateDraft {
  category: string;
  title: string;
  context: string;
  narrative: string;
  question: string;
  options: DebatePollOption[];
  isScale: boolean;
  tujuanInsight: string;
  kategoriIndustri: IndustryCategory;
  behaviorFollowUp: BehaviorFollowUpQuestion | null;
  research: DebateCardResearch;
  slides: DebateCarouselSlide[];
  coverSceneHint: string;
}

/**
 * Bagian B, C, D: 1-call-per-card Gemini WITH Google Search Grounding (`tools: [{ googleSearch: {} }]`).
 * Returns real researched facts (with verified URLs), current trigger, specific per-option arguments
 * with descriptive "Tim ..." names, practical takeaways, card narrative (<=45 words), and 5-6 slides.
 *
 * ZERO template/placeholder fallbacks: if AI fails or returns placeholder output, throws a clear error
 * so the card is marked "Gagal dibuat" instead of ever emitting fake filler text.
 */
export async function generateDebateDraftWithAi(input: {
  topic: string;
  category?: string;
  jenisKartu?: DebateCardKind;
  kategoriIndustri?: string;
  tujuanInsight?: string;
  existingContext?: string;
  existingQuestion?: string;
  existingOptions?: DebatePollOption[];
  availableCategories?: string[];
}): Promise<AiGeneratedDebateDraft> {
  const ai = getGeminiClient();
  const categoriesList =
    input.availableCategories && input.availableCategories.length > 0
      ? input.availableCategories
      : DEFAULT_DEBATE_CATEGORIES;

  const jenis: DebateCardKind = input.jenisKartu === 'INSIGHT' ? 'INSIGHT' : 'RINGAN';
  const existingOptsClean = (input.existingOptions || []).filter((o) => o.label?.trim());
  const existingOptText =
    existingOptsClean.length >= 2
      ? `Opsi poll yang WAJIB dipakai:\n${existingOptsClean.map((o) => `${o.id}. ${o.label}`).join('\n')}`
      : 'Buatkan 2–4 opsi jawaban singkat (maks. 40 karakter tiap opsi, id A, B, C, D).';

  const prompt = `Kamu adalah jurnalis riset & editor konten opini ringan sehari-hari Kurioz untuk pembaca Indonesia.
Lakukan pencarian Google Search untuk meriset topik ini secara nyata sebelum menulis JSON:

TOPIK / JUDUL: "${input.topic}"
JENIS KARTU: ${jenis}
${input.category ? `KATEGORI: ${input.category}` : `PILIH 1 KATEGORI DARI: ${categoriesList.join(', ')}`}
${input.existingContext ? `KONTEKS AWAL ADMIN: ${input.existingContext}` : ''}
${input.existingQuestion ? `PERTANYAAN AWAL ADMIN: ${input.existingQuestion}` : ''}
${existingOptText}
${input.tujuanInsight ? `TUJUAN INSIGHT (INTERNAL): ${input.tujuanInsight}` : ''}

ATURAN WAJIB (SANGAT KETAT):
1. RISET GOOGLE SEARCH & SUMBER KLIK:
   - Cari 1–3 fakta/data terbaru & relevan di Indonesia (data BPS, OJK, BI, survei lembaga riset, aturan pemerintah, atau berita terbaru yang memicu beragam pendapat).
   - DILARANG KERAS mengarang URL, judul artikel, kutipan, atau angka statistik apa pun.
   - Angka, persentase, dan klaim survei HANYA boleh muncul jika berasal dari hasil Google Search beserta nama lembaga/media, tahun, dan URL halaman artikel/riset yang spesifik (DILARANG memakai URL beranda domain seperti https://media.com/ saja).
   - Jika tidak ditemukan halaman artikel/riset spesifik dari Google Search, kembalikan fakta: [] dan JANGAN mencantumkan angka/persentase/klaim survei apa pun di narasi atau slide!
   - Untuk kartu INSIGHT, WAJIB menemukan minimal 1 fakta/survei kredibel bersumber URL halaman spesifik yang valid.
2. LARANGAN KERAS TEMPLATE, PLACEHOLDER & LABEL INTERNAL:
   - DILARANG menulis kalimat klise/template seperti "Alasan praktis yang membuat...", "Pertimbangan utama bagi tim...", "Dianggap lebih nyaman", "Dirasa lebih masuk akal", "Hal praktis sebelum menentukan pilihan", atau mengutip label opsi dalam tanda kutip sebagai pengganti alasan nyata.
   - DILARANG menyertakan kata internal "RINGAN" atau "INSIGHT" di dalam judul (title), dan DILARANG memakai kata "debat", "perdebatan", atau "kubu" di teks yang tampil ke pembaca.
    - Setiap alasan di argumen_per_opsi HARUS konkret, spesifik ke topik, dan mencerminkan alasan asli orang Indonesia sehari-hari.
    - Nama tim (teamName) WAJIB ditulis sentence case (huruf kapital hanya di kata "Tim" dan akronim seperti AI/HP/QRIS/WFH), maks. 5 kata utuh (disarankan 2–4 kata, contoh: "Tim on-cam seperlunya", "Tim ganti-ganti", "Tim tanya dulu", "Tim relakan"). DILARANG berakhir dengan kata terpotong, tanda kutip, koma, garis miring, atau memakai "Sudut pandang A", "Opsi A", atau "Kubu A".
    - Jumlah alasan dan panjang kalimat antar tim WAJIB setara; dilarang ada kalimat identik antar tim; nada netral tanpa kata menghakimi ("aneh", "bodoh", "salah besar", "paling benar", "kesimpulannya"); jangan menyimpulkan mana yang benar.
3. BAHASA, NADA NARASI & BATAS KETAT SLIDE 4:3 (MAKS. 170 KARAKTER, MAKS. 3 POIN):
    - Bahasa Indonesia santai dan percakapan sehari-hari, TANPA emoji dan TANPA tanda pisah panjang / em dash (—) di seluruh field (ganti dengan koma atau titik).
    - DILARANG menyebut partai politik, kandidat pemilu, SARA, atau nama orang biasa.
    - title: maks. 60 karakter, maks. 8 kata, WAJIB berbentuk pertanyaan yang diakhiri tanda tanya (?), huruf kapital HANYA di awal kalimat (sentence case, kecuali akronim seperti AI/HP/QRIS/WFH), tanpa em dash (—), tanpa label RINGAN/INSIGHT.
    - narrative: MAKSIMAL 2 kalimat ringkas (maks. 36 kata) untuk tampil di slide carousel, tanpa em dash (—). WAJIB dibuka dengan situasi konkret sehari-hari. DILARANG menulis kalimat definisi ("X adalah...") atau kata abstrak/kaku.
    - question: maks. 15 kata, netral, huruf kapital hanya di awal kalimat, tanpa em dash (—).
    - options: 2–4 opsi (id A/B/C/D; untuk kartu 2 opsi usahakan label maks. 14 karakter agar tidak terpotong di layar 360px; kartu 3–4 opsi maks. 30 karakter). Setiap opsi WAJIB punya field "optionIcon" yang dipilih sesuai makna opsi dari daftar Lucide icon berikut: ${OPTION_ICON_NAMES.join(', ')}.
    - pemicu_terkini: 1 kalimat ringkas kenapa topik ini relevan sekarang (maks. 135 karakter, tanpa em dash; boleh "" jika topik evergreen).
    - fakta[].teks: setiap fakta WAJIB ringkas (maks. 125 karakter, tanpa em dash) agar muat bersama baris sumber di kotak 4:3 layar 360px.
    - argumen_per_opsi: WAJIB 1 entri terpisah untuk SETIAP opsi di options dengan urutan PERSIS sama dengan options (opsi ke-1 = tim ke-1, dst.), masing-masing punya optionId, teamName (sentence case "Tim ...", maks. 5 kata utuh tanpa tanda kutip/koma/em dash), dan tepat 2 alasan nyata yang ringkas (masing-masing maks. 72 karakter agar TOTAL 1 slide <= 155 karakter, batas keras 170 karakter).
    - takeaway: tepat 2 poin praktis/bermanfaat yang ringkas tanpa em dash (masing-masing maks. 72 karakter agar TOTAL 1 slide <= 155 karakter, batas keras 170 karakter). Poin pertama dipakai untuk baris "Tahukah kamu: ..." setelah vote.
    - coverSceneEnglish: deskripsi 1 kalimat bahasa Inggris untuk foto candid kehidupan sehari-hari di Indonesia format horizontal 4:3 (tanpa merek/logo/teks/tokoh publik/bencana/demo; jika terkait anak, tampak belakang atau tangan saja).

KELUARKAN HANYA SATU OBJEK JSON VALID (tanpa teks tambahan di luar JSON) dengan struktur persis:
{
  "category": "string",
  "title": "string",
  "narrative": "string",
  "question": "string",
  "isScale": false,
  "options": [{ "id": "A", "label": "string", "optionIcon": "sun" }, { "id": "B", "label": "string", "optionIcon": "moon" }],
  "tujuan_insight": "string",
  "kategori_industri": "FMCG|Fintech|Asuransi|Otomotif|Travel|F&B|Ritel|Teknologi|Lainnya",
  "pemicu_terkini": "string",
  "fakta": [
    { "teks": "string", "sumber": "Nama Media/Lembaga", "tahun": "2025", "url": "https://..." }
  ],
  "argumen_per_opsi": [
    { "optionId": "A", "teamName": "Tim ...", "alasan": ["alasan nyata 1", "alasan nyata 2"] },
    { "optionId": "B", "teamName": "Tim ...", "alasan": ["alasan nyata 1", "alasan nyata 2"] }
  ],
  "takeaway": ["poin praktis 1", "poin praktis 2"],
  "behaviorFollowUp": null,
  "coverSceneEnglish": "string"
}`;

  const response = await callGeminiWithRetry(
    [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL],
    async (model) => {
      const config: Record<string, unknown> = {
        tools: [{ googleSearch: {} }],
      };
      if (model === PRIMARY_TEXT_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      return ai.models.generateContent({
        model,
        contents: prompt,
        config,
      });
    }
  );

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('AI tidak mengembalikan isi konten. Silakan klik "Coba lagi".');
  }

  const parsed = extractJsonObjectFromText(rawText) as {
    category?: string;
    title?: string;
    narrative?: string;
    context?: string;
    question?: string;
    isScale?: boolean;
    options?: Array<{ id?: string; label?: string }>;
    tujuan_insight?: string;
    kategori_industri?: string;
    pemicu_terkini?: string;
    fakta?: Array<{ teks?: string; sumber?: string; tahun?: string; url?: string }>;
    argumen_per_opsi?: Array<{ optionId?: string; teamName?: string; alasan?: string[] }>;
    takeaway?: string[];
    behaviorFollowUp?: { question?: string; options?: string[] } | null;
    coverSceneEnglish?: string;
  };

  // Extract verified web grounding chunks from Gemini Search metadata
  const groundingChunks = (
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []
  )
    .map((c) => c?.web)
    .filter((w): w is { uri?: string; title?: string } => Boolean(w && w.uri));

  const optionIds = ['A', 'B', 'C', 'D'];
  const usedIcons = new Set<OptionIconName>();
  const parsedOptions: DebatePollOption[] = (parsed.options || [])
    .slice(0, 4)
    .map((o, idx) => {
      const label = stripEmDashes(stripEmojisFromText(String(o.label || ''))).slice(0, 40);
      const rawIcon = normalizeOptionIconName((o as { optionIcon?: unknown }).optionIcon);
      const optionIcon = inferOptionIconName(label, rawIcon, idx, usedIcons);
      usedIcons.add(optionIcon);
      return {
        id: optionIds[idx],
        label,
        optionIcon,
      };
    })
    .filter((o) => o.label.length > 0);

  const finalOptions =
    existingOptsClean.length >= 2
      ? existingOptsClean.map((o, idx) => ({
          ...o,
          label: stripEmDashes(o.label),
          optionIcon: inferOptionIconName(
            o.label,
            o.optionIcon || parsedOptions[idx]?.optionIcon,
            idx
          ),
        }))
      : parsedOptions;

  if (finalOptions.length < 2) {
    throw new Error('AI gagal menghasilkan minimal 2 opsi jawaban yang valid. Silakan klik "Coba lagi".');
  }

  const rawTitle = toSentenceCaseTitle(
    clampWords(stripLeakedInternalTitleSuffix(parsed.title || input.topic), 8)
  );
  const title = rawTitle ? (rawTitle.endsWith('?') ? rawTitle : `${rawTitle.replace(/[.!]+$/, '')}?`) : '';
  const narrative = stripEmDashes(
    clampWords(parsed.narrative || parsed.context || input.existingContext || '', 40)
  );
  const question = stripEmDashes(
    toSentenceCaseTitle(clampWords(parsed.question || input.existingQuestion || '', 15))
  );
  if (!title || !narrative || !question) {
    throw new Error('Hasil riset AI belum lengkap (judul, narasi, atau pertanyaan kosong). Silakan klik "Coba lagi".');
  }

  const category = input.category?.trim()
    ? normalizeDebateCategory(input.category, categoriesList)
    : normalizeDebateCategory(parsed.category || input.topic, categoriesList);

  const rawInd = String(input.kategoriIndustri || parsed.kategori_industri || '').trim();
  const kategoriIndustri: IndustryCategory = (INDUSTRY_CATEGORIES as readonly string[]).includes(
    rawInd
  )
    ? (rawInd as IndustryCategory)
    : inferIndustryCategory(`${category} ${title} ${narrative} ${parsed.tujuan_insight || ''}`);

  // Sanitize & cross-verify facts strictly against resolved Google Search grounding chunks (never store temporary vertexaisearch redirects!)
  const resolvedGroundingChunks: Array<{ uri: string; title?: string }> = [];
  for (const g of groundingChunks.slice(0, 8)) {
    const resolvedUri = await resolveGroundingRedirectUrl(g.uri);
    if (resolvedUri && !isPlaceholderUrl(resolvedUri) && !isTemporaryGroundingUrl(resolvedUri)) {
      resolvedGroundingChunks.push({ uri: resolvedUri, title: g.title });
    }
  }

  const rawFaktaEntries = Array.isArray(parsed.fakta) ? parsed.fakta : [];
  const mappedFakta: ResearchFactItem[] = [];
  for (let idx = 0; idx < rawFaktaEntries.length; idx += 1) {
    const f = rawFaktaEntries[idx];
    const teks = stripEmDashes(stripEmojisFromText(String(f?.teks || ''))).slice(0, 190);
    let sumber = stripEmDashes(stripEmojisFromText(String(f?.sumber || ''))).slice(0, 80);
    const explicitYear = stripEmojisFromText(String(f?.tahun || '')).slice(0, 10);
    let url = await resolveGroundingRedirectUrl(f?.url);
    if (isPlaceholderUrl(url) || isTemporaryGroundingUrl(url)) {
      url = '';
    }

    // If model omitted URL or returned temporary/placeholder URL, attach matching resolved grounded chunk URL
    if (!url && resolvedGroundingChunks.length > 0) {
      const matchedChunk =
        resolvedGroundingChunks.find(
          (g) =>
            sumber &&
            (g.title?.toLowerCase().includes(sumber.toLowerCase()) ||
              g.uri?.toLowerCase().includes(sumber.toLowerCase().replace(/\s+/g, '')))
        ) || resolvedGroundingChunks[idx % resolvedGroundingChunks.length];
      if (matchedChunk?.uri) {
        url = sanitizeSafeHttpUrl(matchedChunk.uri);
        if (!sumber && matchedChunk.title) {
          sumber = stripEmDashes(stripEmojisFromText(matchedChunk.title)).slice(0, 60);
        }
      }
    }
    const { nama, tahun } = extractSourceNameAndYear(sumber, explicitYear);
    if (
      teks.length >= 12 &&
      nama.length >= 2 &&
      (!url || (!isPlaceholderUrl(url) && !isTemporaryGroundingUrl(url)))
    ) {
      mappedFakta.push({ teks, sumber: nama, tahun, url });
    }
  }
  const fakta: ResearchFactItem[] = mappedFakta.slice(0, 4);

  const pemicuTerkini = stripEmDashes(clampWords(parsed.pemicu_terkini || '', 26));

  // Validate argumen_per_opsi: MUST have real reasons for every option — NO templates!
  const rawArgs = Array.isArray(parsed.argumen_per_opsi) ? parsed.argumen_per_opsi : [];
  const argumenPerOpsi: OptionArgumentItem[] = finalOptions.map((opt, idx) => {
    const found =
      rawArgs.find((a) => String(a.optionId || '').toUpperCase() === opt.id) || rawArgs[idx];
    const teamRaw = stripEmDashes(stripEmojisFromText(String(found?.teamName || ''))).slice(0, 48);
    const teamName = teamRaw ? toSentenceCaseTeamName(teamRaw) : '';
    const alasan = (Array.isArray(found?.alasan) ? found.alasan : [])
      .map((a) => stripEmDashes(clampWords(String(a || ''), 16)))
      .filter((a) => a.length >= 10)
      .slice(0, 3);
    return {
      optionId: opt.id,
      teamName,
      alasan,
    };
  });

  if (argumenPerOpsi.some((a) => !a.teamName || a.alasan.length < 2)) {
    throw new Error(
      'AI belum menghasilkan argumen nyata lengkap untuk setiap opsi. Silakan klik "Coba lagi".'
    );
  }

  for (const arg of argumenPerOpsi) {
    const teamCheck = validateTeamName(arg.teamName);
    if (!teamCheck.valid) {
      throw new Error(
        `AI menghasilkan nama tim tidak valid (${teamCheck.reason}). Silakan klik "Coba lagi".`
      );
    }
  }

  // Balance reason counts across sides
  const minReasonCount = Math.min(...argumenPerOpsi.map((a) => a.alasan.length));
  const balancedArgs: OptionArgumentItem[] = argumenPerOpsi.map((a) => ({
    ...a,
    alasan: a.alasan.slice(0, Math.max(2, minReasonCount)),
  }));

  const takeaway = (Array.isArray(parsed.takeaway) ? parsed.takeaway : [])
    .map((t) => stripEmDashes(clampWords(String(t || ''), 24)))
    .filter((t) => t.length >= 10)
    .slice(0, 3);

  if (takeaway.length === 0) {
    throw new Error(
      'AI belum menghasilkan poin "Yang Perlu Kamu Tahu" (takeaway). Silakan klik "Coba lagi".'
    );
  }

  let research: DebateCardResearch = {
    fakta,
    pemicuTerkini,
    argumenPerOpsi: balancedArgs,
    takeaway,
    researchedAt: new Date().toISOString(),
  };

  let slides: DebateCarouselSlide[] = buildSlidesFromResearch({
    title,
    narrative,
    research,
    options: finalOptions,
  });

  // Item 2: If ANY non-cover slide exceeds 170 chars, > 3 points, or fails 4:3 fit at 360px,
  // AI MUST automatically re-summarize the overflowing slides (up to 2 passes).
  for (let condensePass = 0; condensePass < 2; condensePass += 1) {
    const overflowing = slides
      .map((s, idx) => ({ slide: s, idx, fit: checkSlideFits4x3At360px(s) }))
      .filter((x) => x.slide.type !== 'cover' && !x.fit.fits);
    if (overflowing.length === 0) break;

    const condensePrompt = `Kamu adalah editor Kurioz. Beberapa slide carousel berikut TERLALU PANJANG dan tidak muat di kotak rasio 4:3 pada layar HP 360px (batas KERAS maks. ${MAX_SLIDE_CHARS} karakter total per slide, maks. ${MAX_SLIDE_POINTS} poin, ideal <= 145 karakter jika ada sumber atau <= 155 karakter tanpa sumber).

Ringkas ulang HANYA bagian yang kepanjangan menjadi bahasa Indonesia santai, alami, spesifik, TANPA mengubah makna/fakta/angka/sumber, TANPA emoji, dan TANPA kalimat template klise.
Target:
- pemicu_terkini: maks. 130 karakter
- fakta[].teks: maks. 120 karakter tiap fakta (pertahankan angka & sumber persis)
- argumen_per_opsi: urutan optionId PERSIS sama (${finalOptions.map((o) => o.id).join(', ')}), tiap opsi tepat 2 alasan masing-masing maks. 70 karakter (total <= 145 karakter)
- takeaway: tepat 2 poin masing-masing maks. 70 karakter (total <= 145 karakter)

DATA SAAT INI:
${JSON.stringify({
  pemicu_terkini: research.pemicuTerkini,
  fakta: research.fakta.map((f) => ({ teks: f.teks, sumber: f.sumber, tahun: f.tahun, url: f.url })),
  argumen_per_opsi: research.argumenPerOpsi,
  takeaway: research.takeaway,
})}

SLIDE YANG MELEBIHI BATAS:
${overflowing.map((x) => `- Slide ${x.idx + 1} (${x.slide.label}): ${x.fit.charCount}/${MAX_SLIDE_CHARS} kar, ${x.fit.pointCount} poin (${x.fit.reason || 'tidak muat 4:3'})`).join('\n')}

KELUARKAN HANYA JSON VALID dengan struktur:
{
  "pemicu_terkini": "string",
  "fakta": [{ "teks": "string" }],
  "argumen_per_opsi": [{ "optionId": "A", "teamName": "Tim ...", "alasan": ["poin 1", "poin 2"] }],
  "takeaway": ["poin 1", "poin 2"]
}`;

    const condenseRes = await callGeminiWithRetry(
      [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL],
      async (model) => {
        const config: Record<string, unknown> = {};
        if (model === PRIMARY_TEXT_MODEL) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        return ai.models.generateContent({
          model,
          contents: condensePrompt,
          config,
        });
      }
    );

    const condensedRaw = (condenseRes.text || '').trim();
    if (!condensedRaw) break;
    const condensed = extractJsonObjectFromText(condensedRaw) as {
      pemicu_terkini?: string;
      fakta?: Array<{ teks?: string }>;
      argumen_per_opsi?: Array<{ optionId?: string; teamName?: string; alasan?: string[] }>;
      takeaway?: string[];
    };

    const nextFakta: ResearchFactItem[] = research.fakta.map((orig, idx) => {
      const updatedTeks = stripEmDashes(stripEmojisFromText(String(condensed.fakta?.[idx]?.teks || ''))).trim();
      return {
        ...orig,
        teks: updatedTeks.length >= 12 ? updatedTeks : orig.teks,
      };
    });

    const nextPemicu = stripEmDashes(
      stripEmojisFromText(String(condensed.pemicu_terkini ?? research.pemicuTerkini))
    ).trim();

    const nextArgs: OptionArgumentItem[] = finalOptions.map((opt, idx) => {
      const orig = research.argumenPerOpsi[idx];
      const match = (Array.isArray(condensed.argumen_per_opsi) ? condensed.argumen_per_opsi : []).find(
        (a) => String(a.optionId || '').toUpperCase() === opt.id.toUpperCase()
      );
      const nextAlasan = (Array.isArray(match?.alasan) ? match.alasan : [])
        .map((p) => stripEmDashes(stripEmojisFromText(String(p || ''))).trim())
        .filter((p) => p.length >= 8)
        .slice(0, MAX_SLIDE_POINTS);
      const teamRaw = stripEmDashes(stripEmojisFromText(String(match?.teamName || orig?.teamName || ''))).trim();
      return {
        optionId: opt.id,
        teamName: teamRaw ? toSentenceCaseTeamName(teamRaw) : orig.teamName,
        alasan: nextAlasan.length >= 1 ? nextAlasan : orig.alasan,
      };
    });

    const nextTakeaway = (Array.isArray(condensed.takeaway) ? condensed.takeaway : [])
      .map((t) => stripEmDashes(stripEmojisFromText(String(t || ''))).trim())
      .filter((t) => t.length >= 8)
      .slice(0, MAX_SLIDE_POINTS);

    research = {
      ...research,
      fakta: nextFakta,
      pemicuTerkini: nextPemicu || research.pemicuTerkini,
      argumenPerOpsi: nextArgs,
      takeaway: nextTakeaway.length > 0 ? nextTakeaway : research.takeaway,
    };

    slides = buildSlidesFromResearch({
      title,
      narrative,
      research,
      options: finalOptions,
    });
  }

  const stillOverflowing = slides.find(
    (s) => s.type !== 'cover' && !checkSlideFits4x3At360px(s).fits
  );
  if (stillOverflowing) {
    const fitInfo = checkSlideFits4x3At360px(stillOverflowing);
    throw new Error(
      `Slide "${stillOverflowing.label}" masih melebihi batas 4:3 (${fitInfo.charCount}/${MAX_SLIDE_CHARS} kar) setelah diringkas AI. Silakan klik "Coba lagi".`
    );
  }

  let behaviorFollowUp: BehaviorFollowUpQuestion | null = null;
  if (parsed.behaviorFollowUp?.question?.trim()) {
    const bOpts = (parsed.behaviorFollowUp.options || [])
      .map((l) => stripEmojisFromText(String(l || '')).slice(0, 36))
      .filter(Boolean)
      .slice(0, 4);
    if (bOpts.length >= 2) {
      behaviorFollowUp = {
        question: clampWords(parsed.behaviorFollowUp.question, 18),
        options: bOpts.map((label, idx) => ({
          id: optionIds[idx] || `B${idx + 1}`,
          label,
        })),
        timing: 'immediate',
      };
    }
  }

  // Strict post-AI template/duplicate validation before returning!
  const check = validateDebateCard({
    jenisKartu: jenis,
    title,
    context: narrative,
    narrative,
    question,
    options: finalOptions,
    research,
    slides,
    tujuanInsight: input.tujuanInsight || parsed.tujuan_insight || '',
    pertanyaanPerilakuTerkait: behaviorFollowUp,
  });

  const hardTemplateOrDup = check.blockers.find(
    (b) =>
      b.code === 'BLOCK_TEMPLATE_PLACEHOLDER' ||
      b.code === 'BLOCK_QUOTED_OPTION_TEMPLATE' ||
      b.code === 'BLOCK_DUPLICATE_SIDE_POINTS'
  );
  if (hardTemplateOrDup) {
    throw new Error(
      `Hasil AI ditolak oleh validasi kualitas: ${hardTemplateOrDup.message} Silakan klik "Coba lagi".`
    );
  }

  return {
    category,
    title,
    context: narrative,
    narrative,
    question,
    options: finalOptions,
    isScale:
      typeof parsed.isScale === 'boolean' ? parsed.isScale : detectIsScaleOptions(finalOptions),
    tujuanInsight: stripEmojisFromText(input.tujuanInsight || parsed.tujuan_insight || '').slice(
      0,
      180
    ),
    kategoriIndustri,
    behaviorFollowUp,
    research,
    slides,
    coverSceneHint: sanitizeCoverSceneDescription(parsed.coverSceneEnglish || '', title),
  };
}

/**
 * Bagian E: Generates 1 or 2 photorealistic 1:1 Indonesian everyday cover photos (1080x1080 WebP)
 * with retry + fallback model + strict file persistence verification.
 */
export async function generateCoverPhotoVariations(input: {
  topic: string;
  category?: string;
  sceneHint?: string;
  adminNote?: string;
  count?: 1 | 2;
}): Promise<{
  variations: Array<{ url: string; prompt: string }>;
  promptUsed: string;
  generatedCount: number;
  estimatedUsd: number;
  status: 'ready' | 'failed';
  error?: string;
}> {
  const ai = getGeminiClient();
  ensureCoverDir();

  let sceneDescription = input.sceneHint?.trim() || '';
  if (!sceneDescription) {
    try {
      const sceneRes = await callGeminiWithRetry(
        [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL],
        (model) =>
          ai.models.generateContent({
            model,
            contents: `Write ONE short English visual scene description (max 25 words) for a photorealistic candid Indonesian everyday-life photo representing this debate topic:
Topic: "${input.topic}"
Category: "${input.category || 'Everyday life'}"
Rules: authentic Indonesian everyday setting, warm natural lighting, NO brand names, NO store logos, NO text, NO public figures, NO disasters/protests, NO children's faces (if child-related, use hands/back view/silhouette). Output plain scene text only.`,
            config:
              model === PRIMARY_TEXT_MODEL
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : undefined,
          })
      );
      sceneDescription = (sceneRes.text || '').trim();
    } catch {
      sceneDescription = `authentic everyday Indonesian lifestyle scene illustrating ${input.topic}`;
    }
  }

  const fullPrompt = buildPhotorealisticIndonesianPrompt(
    input.topic,
    sceneDescription,
    input.adminNote
  );
  const variationCount = input.count === 2 ? 2 : 1;
  const variations: Array<{ url: string; prompt: string }> = [];
  let lastError = '';

  const angleHints = [
    'natural candid eye-level framing, warm morning or afternoon light',
    'slightly wider lifestyle editorial framing, cozy golden hour ambient light',
  ];

  for (let i = 0; i < variationCount; i += 1) {
    try {
      const variantPrompt =
        variationCount === 2 ? `${fullPrompt} Camera angle: ${angleHints[i]}.` : fullPrompt;

      const response = await callGeminiWithRetry(
        [PRIMARY_IMAGE_MODEL, FALLBACK_IMAGE_MODEL],
        (model) =>
          ai.models.generateContent({
            model,
            contents: {
              parts: [{ text: variantPrompt }],
            },
            config: {
              imageConfig: {
                aspectRatio: '4:3',
              },
            },
          })
      );

      let inlineData: { data: string; mimeType?: string } | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          inlineData = {
            data: part.inlineData.data,
            mimeType: part.inlineData.mimeType || 'image/png',
          };
          break;
        }
      }

      if (!inlineData) {
        lastError = 'Model gambar tidak mengembalikan data foto.';
        continue;
      }

      const rawBuf = Buffer.from(inlineData.data, 'base64');
      const webpBuf = await sharp(rawBuf)
        .resize(1200, 900, { fit: 'cover', position: 'centre' })
        .webp({ quality: 82 })
        .toBuffer();

      const fileName = `cover-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.webp`;
      const absPath = path.resolve(COVER_UPLOAD_DIR, fileName);
      if (!absPath.startsWith(COVER_UPLOAD_DIR + path.sep)) {
        throw new Error('Path foto tidak valid.');
      }
      fs.writeFileSync(absPath, webpBuf);

      // Verify file genuinely exists & is non-empty on disk
      const stat = fs.statSync(absPath);
      if (!stat.isFile() || stat.size < 1024) {
        throw new Error('File foto WebP gagal tersimpan dengan utuh.');
      }

      const publicUrl = `/uploads/poll-covers/${fileName}`;
      await saveMediaAsset(publicUrl, 'image/webp', webpBuf);

      variations.push({
        url: publicUrl,
        prompt: variantPrompt,
      });
    } catch (err) {
      lastError = formatFriendlyGeminiError(err);
    }
  }

  const succeeded = variations.length > 0;
  return {
    variations,
    promptUsed: fullPrompt,
    generatedCount: variations.length,
    estimatedUsd: Number((variations.length * ESTIMATED_USD_PER_COVER_IMAGE).toFixed(4)),
    status: succeeded ? 'ready' : 'failed',
    ...(!succeeded ? { error: lastError || 'Gagal membuat foto cover AI.' } : {}),
  };
}

/**
 * Validates and compresses an admin-uploaded licensed cover photo into 1080x1080 WebP.
 */
export async function saveUploadedCoverPhoto(
  dataUrl: string,
  slugHint = 'upload'
): Promise<{ url: string }> {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Format foto harus JPG, PNG, atau WebP.');
  }
  const rawBuf = Buffer.from(match[2], 'base64');
  if (rawBuf.length > 5 * 1024 * 1024) {
    throw new Error('Ukuran foto maksimal 5 MB.');
  }
  ensureCoverDir();
  const webpBuf = await sharp(rawBuf)
    .resize(1200, 900, { fit: 'cover', position: 'centre' })
    .webp({ quality: 84 })
    .toBuffer();

  const safeSlug =
    stripEmojisFromText(slugHint)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'upload';
  const fileName = `${safeSlug}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.webp`;
  const absPath = path.resolve(COVER_UPLOAD_DIR, fileName);
  if (!absPath.startsWith(COVER_UPLOAD_DIR + path.sep)) {
    throw new Error('Path upload tidak valid.');
  }
  fs.writeFileSync(absPath, webpBuf);
  const publicUrl = `/uploads/poll-covers/${fileName}`;
  await saveMediaAsset(publicUrl, 'image/webp', webpBuf);
  return { url: publicUrl };
}

export interface TopicSuggestionModerationResult {
  status: 'ok' | 'rejected' | 'duplicate';
  rejectionReason?: string;
  duplicateCard?: { id: string; slug: string; title: string };
  polishedTitle: string;
  polishedOptions: string[];
  polishedReason: string;
  suggestedTags: string[];
}

const LOCAL_SUGGESTION_REJECT_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(pdip|pdi-p|gerindra|golkar|pkb|nasdem|pks|pan|demokrat|psi|perindo|ppp|hanura|partai politik|pilpres|pilkada|capres|cawapres|caleg|coblos|kampanye|prabowo|jokowi|anies|ganjar|gibran|megawati)\b/i,
    reason: 'Usulan mengandung topik politik praktis atau kandidat pemilu yang tidak tayang di Kurioz.',
  },
  {
    re: /\b(kafir|murtad|penistaan agama|rasis|pribumi vs non|etnis tertentu|anti islam|anti kristen|anti china|anti cina|sara)\b/i,
    reason: 'Usulan menyinggung isu SARA yang berpotensi memecah belah.',
  },
  {
    re: /\b(bokep|porno|pornografi|mesum|ngentot|open bo|prostitusi|seks bebas|konten dewasa|18\+)\b/i,
    reason: 'Usulan mengandung konten seksual yang tidak sesuai pedoman komunitas Kurioz.',
  },
  {
    re: /\b(judi online|judol|slot gacor|narkoba|sabu|ganja|beli senjata|tipu orang|hack akun|bobol rekening|bunuh diri)\b/i,
    reason: 'Usulan mengandung ajakan atau konten aktivitas ilegal/berbahaya.',
  },
  {
    re: /(\b08\d{8,12}\b|\b\+?62\d{8,12}\b|\b\d{16}\b|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
    reason: 'Usulan memuat data pribadi (nomor telepon, NIK, atau email). Hapus data pribadi terlebih dulu.',
  },
];

/**
 * Server-side Gemini moderation + duplicate detection + Indonesian spelling polish
 * for user-submitted poll suggestions before they enter the admin queue.
 */
export async function moderateAndPolishTopicSuggestionWithGemini(params: {
  question: string;
  options: string[];
  category: string;
  reason?: string;
  existingCards: Array<{ id: string; slug: string; title: string; question?: string; options?: Array<{ label: string }> }>;
  existingSuggestions?: Array<{ id: string; title: string }>;
}): Promise<TopicSuggestionModerationResult> {
  const cleanTitle = stripEmojisFromText(params.question).slice(0, 80);
  const cleanOptions = params.options
    .map((o) => stripEmojisFromText(o).slice(0, MAX_OPTION_LABEL_CHARS))
    .filter(Boolean)
    .slice(0, 4);
  const cleanReason = stripEmojisFromText(params.reason || '').slice(0, 200);

  const combinedText = `${cleanTitle} ${cleanOptions.join(' ')} ${cleanReason}`;

  // 1. Fast deterministic local safety guard
  for (const rule of LOCAL_SUGGESTION_REJECT_PATTERNS) {
    if (rule.re.test(combinedText)) {
      return {
        status: 'rejected',
        rejectionReason: rule.reason,
        polishedTitle: cleanTitle,
        polishedOptions: cleanOptions,
        polishedReason: cleanReason,
        suggestedTags: [],
      };
    }
  }

  // 2. Fast local duplicate pre-check against existing published cards & active suggestions
  const scoredCards = params.existingCards
    .map((card) => {
      const scoreTitle = computeTextSimilarity(cleanTitle, `${card.title} ${card.question || ''}`);
      const cardAll = `${card.title} ${card.question || ''} ${(card.options || []).map((o) => o.label).join(' ')}`;
      const scoreFull = computeTextSimilarity(`${cleanTitle} ${cleanOptions.join(' ')}`, cardAll);
      return { card, score: Math.max(scoreTitle, scoreFull) };
    })
    .sort((a, b) => b.score - a.score);

  if (scoredCards[0] && scoredCards[0].score >= 0.68) {
    return {
      status: 'duplicate',
      duplicateCard: {
        id: scoredCards[0].card.id,
        slug: scoredCards[0].card.slug,
        title: scoredCards[0].card.title,
      },
      polishedTitle: cleanTitle,
      polishedOptions: cleanOptions,
      polishedReason: cleanReason,
      suggestedTags: [],
    };
  }

  for (const sug of params.existingSuggestions || []) {
    if (computeTextSimilarity(cleanTitle, sug.title) >= 0.72) {
      return {
        status: 'duplicate',
        duplicateCard: {
          id: sug.id,
          slug: '',
          title: sug.title,
        },
        polishedTitle: cleanTitle,
        polishedOptions: cleanOptions,
        polishedReason: cleanReason,
        suggestedTags: [],
      };
    }
  }

  // 3. Call Gemini for nuanced moderation, semantic duplicate detection, and Indonesian spelling polish
  const topCandidates = scoredCards.slice(0, 12).map((c) => ({
    id: c.card.id,
    slug: c.card.slug,
    title: c.card.title,
    options: (c.card.options || []).map((o) => o.label),
  }));

  const ai = getGeminiClient();
  const prompt = `Kamu adalah moderator & editor bahasa Indonesia untuk fitur "Usulan Polling" di Kurioz.
Tugasmu memeriksa 1 usulan polling dari pengguna sebelum masuk antrean redaksi.

USULAN PENGGUNA:
- Pertanyaan: "${cleanTitle}"
- Opsi (${cleanOptions.length}): ${JSON.stringify(cleanOptions)}
- Kategori: "${params.category}"
- Alasan/konteks: "${cleanReason}"

POLLING YANG SUDAH ADA (kandidat terdekat untuk cek duplikat):
${JSON.stringify(topCandidates)}

ATURAN PEMERIKSAAN:
1. TOLAK (status = "rejected") jika mengandung salah satu dari:
   - SARA (menghina/memecah belah suku, agama, ras, antargolongan)
   - Politik praktis, partai, atau kandidat pemilu
   - Konten seksual / dewasa
   - Menyerang/menjelekkan orang tertentu atau merek spesifik secara personal/fitnah
   - Data pribadi (nomor HP, alamat rumah, NIK, akun pribadi)
   - Ajakan aktivitas ilegal atau berbahaya
   Berikan "rejectionReason" singkat (1 kalimat bahasa Indonesia yang sopan & jelas).
2. DUPLIKAT (status = "duplicate") jika topik & inti pertanyaannya sangat mirip/sama dengan salah satu polling di daftar di atas. Isi "duplicateCardId" sesuai id dari daftar.
3. LOLOS (status = "ok"):
   - Rapikan ejaan bahasa Indonesia (typo, tanda tanya wajib di akhir judul, huruf kapital hanya di awal kalimat / sentence case kecuali akronim AI/HP/WFH/QRIS, tanpa tanda pisah panjang / em dash —) TANPA mengubah makna asli pengguna.
   - "polishedTitle" wajib berbentuk pertanyaan diakhiri "?" dan <= 80 karakter.
   - "polishedOptions" wajib jumlahnya sama persis (${cleanOptions.length}) dan masing-masing <= 24 karakter.
   - "polishedReason" dirapikan ejaannya tanpa em dash, <= 200 karakter.
   - "suggestedTags": 4-6 kata kunci pencarian huruf kecil bahasa Indonesia yang relevan.

KELUARKAN HANYA SATU OBJEK JSON VALID:
{
  "status": "ok" | "rejected" | "duplicate",
  "rejectionReason": "string atau kosong",
  "duplicateCardId": "id dari daftar atau kosong",
  "polishedTitle": "string",
  "polishedOptions": ["string"],
  "polishedReason": "string",
  "suggestedTags": ["string"]
}`;

  const response = await callGeminiWithRetry(
    [PRIMARY_TEXT_MODEL, FALLBACK_TEXT_MODEL],
    async (model) => {
      const config: Record<string, unknown> = {
        responseMimeType: 'application/json',
      };
      if (model === PRIMARY_TEXT_MODEL) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }
      return ai.models.generateContent({
        model,
        contents: prompt,
        config,
      });
    }
  );

  const rawText = (response.text || '').trim();
  const parsed = extractJsonObjectFromText(rawText) as {
    status?: string;
    rejectionReason?: string;
    duplicateCardId?: string;
    polishedTitle?: string;
    polishedOptions?: string[];
    polishedReason?: string;
    suggestedTags?: string[];
  };

  if (parsed.status === 'rejected') {
    return {
      status: 'rejected',
      rejectionReason:
        stripEmojisFromText(String(parsed.rejectionReason || '')).slice(0, 180) ||
        'Usulan tidak memenuhi pedoman komunitas Kurioz.',
      polishedTitle: cleanTitle,
      polishedOptions: cleanOptions,
      polishedReason: cleanReason,
      suggestedTags: [],
    };
  }

  if (parsed.status === 'duplicate' && parsed.duplicateCardId) {
    const matched = params.existingCards.find((c) => c.id === parsed.duplicateCardId);
    if (matched) {
      return {
        status: 'duplicate',
        duplicateCard: {
          id: matched.id,
          slug: matched.slug,
          title: matched.title,
        },
        polishedTitle: cleanTitle,
        polishedOptions: cleanOptions,
        polishedReason: cleanReason,
        suggestedTags: [],
      };
    }
  }

  const polishedTitle =
    toSentenceCaseTitle(stripEmojisFromText(String(parsed.polishedTitle || cleanTitle))).slice(0, 80) ||
    cleanTitle;
  const rawPolishedOpts = Array.isArray(parsed.polishedOptions) ? parsed.polishedOptions : [];
  const polishedOptions = cleanOptions.map((orig, idx) => {
    const candidate = stripEmojisFromText(String(rawPolishedOpts[idx] || orig)).slice(0, 24);
    return candidate || orig;
  });
  const polishedReason = stripEmojisFromText(String(parsed.polishedReason ?? cleanReason)).slice(0, 200);
  const suggestedTags = (Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [])
    .map((t) => stripEmojisFromText(String(t || '')).toLowerCase().trim())
    .filter((t) => t.length >= 2 && t.length <= 28)
    .slice(0, 8);

  return {
    status: 'ok',
    polishedTitle,
    polishedOptions,
    polishedReason,
    suggestedTags,
  };
}

