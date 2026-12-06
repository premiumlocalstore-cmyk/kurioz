import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_DEBATE_ADMIN_SETTINGS,
  INSIGHT_METHODOLOGY_NOTE,
  MIN_PUBLIC_VOTES_FOR_PERCENTAGE,
  MIN_SEGMENT_RESPONDENTS,
  alignTeamSlidesToOptionOrder,
  buildSlidesFromResearch,
  checkSlideFits4x3At360px,
  checkTeamSlideOrderMatchesOptions,
  condenseSlideToFit4x3,
  extractSourceNameAndYear,
  generateDebateSlug,
  getIslandGroupFromProvince,
  hasUnsourcedStatClaim,
  isHomepageOnlyUrl,
  isTemporaryGroundingUrl,
  normalizeDebateCategory,
  sanitizeSafeHttpUrl,
  stripEmDashes,
  stripEmojisFromText,
  stripLeakedInternalTitleSuffix,
  toPublicDebatePollCard,
  toSentenceCaseSlideLabel,
  toSentenceCaseTeamName,
  toSentenceCaseTitle,
  validateDebateCard,
  validateTeamName,
  type BehaviorVoteRecord,
  type CoverPhotoStatus,
  type DebateAdminSettings,
  type DebateCardResearch,
  type DebateCardStatus,
  type DebatePairRole,
  type DebatePollCardRecord,
  type DebatePollVoteRecord,
  type FeedSourceType,
  type KoleksiAnsweredPollItem,
  type KoleksiCardItem,
  type KoleksiCardUnlockEvent,
  type KoleksiPayload,
  type PublicDebatePollCard,
  type StructuredSourceRef,
} from '../lib/pollDebateTypes.ts';
import {
  GOLD_CARD_THRESHOLD,
  QUALIFYING_MIN_DWELL_MS,
  REGULAR_CARD_THRESHOLD,
  SI_PETA_CATEGORY_THRESHOLD,
  WARGA_CARD_BY_ID,
  WARGA_KURIOZ_CARDS,
  getLockedRequirementCopy,
  getWargaCardForCategory,
  type WargaCardId,
  type WargaCardTier,
} from '../lib/wargaKuriozCatalog.ts';
import {
  WARGA_ASSET_MAX_BYTES,
  ensureAllWargaAssetsGenerated,
  generateWargaAiAsset,
  generateWargaVectorAsset,
  getWargaAssetInfo,
  type WargaAssetInfo,
} from './wargaKuriozAssets.ts';
import {
  autoGenerateCardTags,
  categoryToSlug,
  scoreCardSearchMatch,
  slugToCategory,
} from '../lib/searchAndCategories.ts';
import {
  getAdminKvSetting,
  listAdminArticles,
  listArticleStats,
  purgeAllNewsContent,
  saveAdminKvSetting,
  saveMediaAsset,
} from './db.ts';
import {
  clearAllPollVotesAndArticleRefs,
  findReaderByShareCode,
  findReaderProfile,
  getAllPollVotes,
  getPublicTopPointsLeaderboard,
  getReaderDataHealthSummary,
  getReaderInterestProfile,
  getReaderMembershipDistributionAndResolver,
  grantPublishedSuggestionReward,
  updateReaderInterestSignal,
} from './readerStore.ts';
import { resetPollModerationMemory } from './pollStore.ts';
import { INITIAL_K01_K20_POLL_SEEDS } from './initialPollSeed.ts';
import { BATCH_K21_K40_POLL_SEEDS } from './batch2PollSeed.ts';
import {
  getApprovedCommentCountMap,
  syncCommentTeamNamesForCards,
} from './debateCommentStore.ts';
import {
  computeD7RetentionByLevel,
  computeDebateAnalyticsSummary60d,
  get48HourCardVoteRates,
  get7DayCardVoteRates,
  getTrendingSearchKeywordsFromAnalytics,
  purgeAnalyticsEventsForTestCard,
  recordDebateAnalyticsEvent,
  type AnalyticsEntryPath,
  type D7RetentionByLevelRow,
  type DebateAnalyticsSummary60d,
} from './debateAnalyticsStore.ts';
import {
  inferOptionIconName,
  normalizeOptionIconName,
} from '../lib/optionIconNames.ts';
import {
  computeMembershipTransactionMetrics,
  getSuggestionWeeklyMetrics,
  isEveningWib,
  markTopicSuggestionPublished,
} from './membershipStore.ts';
import {
  AGE_RANGE_OPTIONS,
  type AgeRangeOption,
  type MembershipLevelId,
  type TomorrowPollTeaser,
} from '../lib/pointsSystem.ts';
import {
  LAGI_RAMAI_TOP_LIMIT,
  MIN_AGE_GROUP_PARTICIPANTS,
  computeOptionStats,
  type LagiRamaiAgePollItem,
  type LagiRamaiPayload,
  type LagiRamaiTopPollItem,
} from '../lib/lagiRamaiTypes.ts';

interface PersistedDebateDatabase {
  cards: DebatePollCardRecord[];
  votes: DebatePollVoteRecord[];
  behaviorVotes: BehaviorVoteRecord[];
  settings: DebateAdminSettings;
  pollOfTheDayId: string | null;
  koleksiSeenAt?: Record<string, string>;
}

export interface BaselineExportRecord {
  exportedAt: string;
  rowCount: number;
  csv: string;
  purgedArticlesCount: number;
  purgedVotesCount: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-debate-polls.json');
const KV_STORE_KEY = 'kurioz_debate_store_v1';
const KV_BASELINE_KEY = 'kurioz_debate_baseline_csv_v1';
const KV_BAGIAN0_DONE_KEY = 'kurioz_debate_bagian0_purged_v1';
const KV_SEED_K01_K20_KEY = 'kurioz_debate_seed_k01_k20_v1';
const KV_SEED_K21_K40_KEY = 'kurioz_debate_seed_k21_k40_v1';
const KV_PUBLISH_K21_K40_KEY = 'kurioz_debate_publish_k21_k40_v1';
const KV_P0_CLEANUP_KEY = 'kurioz_debate_unslop_v4';
const AUTO_CONTENT_CONFIG_KV_KEY = 'auto_content_engine_config_v1';

// IP rate limiting window: 30 votes/min
const IP_RATE_LIMIT_MAX = 30;
const IP_RATE_WINDOW_MS = 60_000;
const ipVoteTimestamps = new Map<string, number[]>();

let dbLoaded = false;
let dbLoadPromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let schedulerInterval: ReturnType<typeof setInterval> | null = null;

const memoryDb: PersistedDebateDatabase = {
  cards: [],
  votes: [],
  behaviorVotes: [],
  settings: { ...DEFAULT_DEBATE_ADMIN_SETTINGS },
  pollOfTheDayId: null,
  koleksiSeenAt: {},
};

function mergeSettings(raw: Partial<DebateAdminSettings> | undefined): DebateAdminSettings {
  const normalizedCategories =
    Array.isArray(raw?.categories) && raw.categories.length > 0
      ? Array.from(new Set(raw.categories.map((c) => normalizeDebateCategory(c)).filter(Boolean)))
      : [...DEFAULT_DEBATE_ADMIN_SETTINGS.categories];

  const rawCompat = raw as
    | (Partial<DebateAdminSettings> & {
        COMPANY_LEGAL_NAME?: unknown;
        BRAND_CONTACT_EMAIL?: unknown;
        PILOT_SLOTS_LEFT?: unknown;
      })
    | undefined;

  const isLegacySettingsWithoutBrandFields =
    raw !== undefined &&
    rawCompat?.brandContactEmail === undefined &&
    rawCompat?.BRAND_CONTACT_EMAIL === undefined &&
    rawCompat?.pilotSlotsLeft === undefined &&
    rawCompat?.PILOT_SLOTS_LEFT === undefined;

  const rawLegal =
    typeof raw?.companyLegalName === 'string'
      ? raw.companyLegalName.trim().slice(0, 120)
      : typeof rawCompat?.COMPANY_LEGAL_NAME === 'string'
        ? rawCompat.COMPANY_LEGAL_NAME.trim().slice(0, 120)
        : undefined;

  const resolvedLegalName =
    rawLegal !== undefined && !(isLegacySettingsWithoutBrandFields && rawLegal === '')
      ? rawLegal
      : (process.env.COMPANY_LEGAL_NAME || DEFAULT_DEBATE_ADMIN_SETTINGS.companyLegalName)
          .trim()
          .slice(0, 120);

  const rawBrandEmail =
    typeof raw?.brandContactEmail === 'string'
      ? raw.brandContactEmail.trim()
      : typeof rawCompat?.BRAND_CONTACT_EMAIL === 'string'
        ? rawCompat.BRAND_CONTACT_EMAIL.trim()
        : '';
  const normalizedRawBrandEmail =
    rawBrandEmail.toLowerCase() === 'brand@kurioz.co.id' ? 'brand@kurioz.id' : rawBrandEmail;
  const resolvedBrandEmail =
    normalizedRawBrandEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedRawBrandEmail)
      ? normalizedRawBrandEmail.toLowerCase().slice(0, 150)
      : (process.env.BRAND_CONTACT_EMAIL || DEFAULT_DEBATE_ADMIN_SETTINGS.brandContactEmail)
          .trim()
          .toLowerCase()
          .replace(/^brand@kurioz\.co\.id$/, 'brand@kurioz.id')
          .slice(0, 150);

  const envPilotSlots = Number(process.env.PILOT_SLOTS_LEFT);
  const rawPilot =
    typeof raw?.pilotSlotsLeft === 'number' && Number.isFinite(raw.pilotSlotsLeft)
      ? raw.pilotSlotsLeft
      : typeof rawCompat?.PILOT_SLOTS_LEFT === 'number' && Number.isFinite(rawCompat.PILOT_SLOTS_LEFT)
        ? rawCompat.PILOT_SLOTS_LEFT
        : Number.isFinite(envPilotSlots) && process.env.PILOT_SLOTS_LEFT !== '' && process.env.PILOT_SLOTS_LEFT !== undefined
          ? envPilotSlots
          : DEFAULT_DEBATE_ADMIN_SETTINGS.pilotSlotsLeft;

  const resolvedPilotSlots = Math.max(0, Math.min(100, Math.round(rawPilot)));

  const resolvedPricePerResponse =
    typeof raw?.pricePerResponseIdr === 'number' && Number.isFinite(raw.pricePerResponseIdr) && raw.pricePerResponseIdr > 0
      ? Math.max(100, Math.min(100_000, Math.round(raw.pricePerResponseIdr)))
      : DEFAULT_DEBATE_ADMIN_SETTINGS.pricePerResponseIdr;

  const resolvedMinSponsored =
    typeof raw?.minSponsoredPriceIdr === 'number' && Number.isFinite(raw.minSponsoredPriceIdr) && raw.minSponsoredPriceIdr > 0
      ? Math.max(50_000, Math.min(500_000_000, Math.round(raw.minSponsoredPriceIdr)))
      : DEFAULT_DEBATE_ADMIN_SETTINGS.minSponsoredPriceIdr;

  const resolvedCustomStart =
    typeof raw?.customResearchStartPriceIdr === 'number' &&
    Number.isFinite(raw.customResearchStartPriceIdr) &&
    raw.customResearchStartPriceIdr > 0
      ? Math.max(100_000, Math.min(500_000_000, Math.round(raw.customResearchStartPriceIdr)))
      : DEFAULT_DEBATE_ADMIN_SETTINGS.customResearchStartPriceIdr;

  return {
    categories:
      normalizedCategories.length > 0
        ? normalizedCategories
        : [...DEFAULT_DEBATE_ADMIN_SETTINGS.categories],
    ringanRatioPct:
      typeof raw?.ringanRatioPct === 'number' && Number.isFinite(raw.ringanRatioPct)
        ? Math.max(0, Math.min(100, Math.round(raw.ringanRatioPct)))
        : DEFAULT_DEBATE_ADMIN_SETTINGS.ringanRatioPct,
    insightRatioPct:
      typeof raw?.insightRatioPct === 'number' && Number.isFinite(raw.insightRatioPct)
        ? Math.max(0, Math.min(100, Math.round(raw.insightRatioPct)))
        : DEFAULT_DEBATE_ADMIN_SETTINGS.insightRatioPct,
    maxConsecutiveInsight:
      typeof raw?.maxConsecutiveInsight === 'number' && raw.maxConsecutiveInsight >= 1
        ? Math.min(5, Math.round(raw.maxConsecutiveInsight))
        : DEFAULT_DEBATE_ADMIN_SETTINGS.maxConsecutiveInsight,
    defaultDailyScheduleCount:
      typeof raw?.defaultDailyScheduleCount === 'number' && raw.defaultDailyScheduleCount >= 1
        ? Math.min(20, Math.round(raw.defaultDailyScheduleCount))
        : DEFAULT_DEBATE_ADMIN_SETTINGS.defaultDailyScheduleCount,
    defaultScheduleWibHours:
      Array.isArray(raw?.defaultScheduleWibHours) && raw.defaultScheduleWibHours.length > 0
        ? raw.defaultScheduleWibHours
        : [...DEFAULT_DEBATE_ADMIN_SETTINGS.defaultScheduleWibHours],
    imageCostPerPhotoUsd:
      typeof raw?.imageCostPerPhotoUsd === 'number' && raw.imageCostPerPhotoUsd > 0
        ? raw.imageCostPerPhotoUsd
        : DEFAULT_DEBATE_ADMIN_SETTINGS.imageCostPerPhotoUsd,
    usdToIdrRate:
      typeof raw?.usdToIdrRate === 'number' && raw.usdToIdrRate > 0
        ? raw.usdToIdrRate
        : DEFAULT_DEBATE_ADMIN_SETTINGS.usdToIdrRate,
    imageMonthlyStats:
      raw?.imageMonthlyStats && typeof raw.imageMonthlyStats === 'object'
        ? raw.imageMonthlyStats
        : {},
    companyLegalName: resolvedLegalName,
    brandContactEmail: resolvedBrandEmail,
    pilotSlotsLeft: resolvedPilotSlots,
    pricePerResponseIdr: resolvedPricePerResponse,
    minSponsoredPriceIdr: resolvedMinSponsored,
    customResearchStartPriceIdr: resolvedCustomStart,
  };
}

const LEGACY_OPTION_LABEL_MAP: Record<string, string> = {
  'skip dulu, mending beli / minum yang lain': 'Beli jadi aja',
  'skip dulu, mending beli': 'Beli jadi aja',
  'bayar sesuai pesanan masing-masing': 'Bayar sesuai pesanan',
  'dengerin dulu sampai kelar, baru intip': 'Dengar dulu baru intip',
  'tergantung bagiannya, kadang normal kadang cepat': 'Tergantung bagiannya',
  'nggak pakai promo sama sekali': 'Nggak pakai promo',
  'nggak nemu opsi itu / udah lupa': 'Nggak nemu / udah lupa',
  'gabungin dua-duanya biar akurat': 'Gabungin keduanya',
  'cocokin catatan sama aplikasi': 'Cocokin keduanya',
  'bawa botol, isi di gerai refill': 'Isi di gerai refill',
  'cara lain / lupa / belum beli': 'Lainnya / belum beli',
  'cek halaman status secara berkala': 'Cek status berkala',
  'telepon langsung customer service': 'Telepon langsung CS',
};

function sanitizeOptionLabel(rawLabel: string): string {
  const cleaned = stripEmDashes(stripEmojisFromText(String(rawLabel || '')))
    .replace(/\s+/g, ' ')
    .trim();
  const mapped = LEGACY_OPTION_LABEL_MAP[cleaned.toLowerCase()];
  return mapped || cleaned;
}

function normalizeLoadedCard(raw: DebatePollCardRecord): DebatePollCardRecord {
  const normalizedCategory = normalizeDebateCategory(raw.category || 'Makanan');
  const normalizedTitle = toSentenceCaseTitle(raw.title || '');
  const normalizedQuestion = raw.question ? toSentenceCaseTitle(raw.question) : normalizedTitle;
  const normalizedContext = stripEmDashes(raw.context || '');
  const normalizedNarrative = stripEmDashes(raw.narrative ?? raw.context ?? '');
  const normalizedOptions = Array.isArray(raw.options)
    ? raw.options.map((opt, idx) => {
        const cleanLabel = sanitizeOptionLabel(opt.label);
        return {
          ...opt,
          label: cleanLabel,
          optionIcon:
            normalizeOptionIconName(opt.optionIcon) ??
            inferOptionIconName(cleanLabel, normalizedCategory, idx),
        };
      })
    : [];
  const normalizedResearch: DebateCardResearch | null = raw.research
    ? {
        ...raw.research,
        pemicuTerkini: stripEmDashes(raw.research.pemicuTerkini || ''),
        fakta: Array.isArray(raw.research.fakta)
          ? raw.research.fakta.map((f) => ({
              ...f,
              teks: stripEmDashes(f.teks || ''),
              sumber: stripEmDashes(f.sumber || ''),
              url: isTemporaryGroundingUrl(f.url) ? '' : sanitizeSafeHttpUrl(f.url),
            }))
          : [],
        argumenPerOpsi: Array.isArray(raw.research.argumenPerOpsi)
          ? raw.research.argumenPerOpsi.map((a) => ({
              ...a,
              teamName: toSentenceCaseTeamName(a.teamName || ''),
              alasan: Array.isArray(a.alasan) ? a.alasan.map((al) => stripEmDashes(al)) : [],
            }))
          : [],
        takeaway: Array.isArray(raw.research.takeaway)
          ? raw.research.takeaway.map((t) => stripEmDashes(t))
          : [],
      }
    : null;
  const normalizedSlides = Array.isArray(raw.slides)
    ? raw.slides.map((s) => {
        const isTeam =
          s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d';
        const label = toSentenceCaseSlideLabel(isTeam ? s.campName || s.label : s.label, s.type);
        const cleanSources = Array.isArray(s.sources)
          ? s.sources.map((src) => ({
              ...src,
              url: isTemporaryGroundingUrl(src.url) ? '' : sanitizeSafeHttpUrl(src.url),
            }))
          : s.sources;
        return {
          ...s,
          label,
          ...(isTeam ? { campName: label } : {}),
          ...(cleanSources ? { sources: cleanSources } : {}),
          ...(s.type === 'cover' ? { heading: normalizedTitle } : {}),
          ...(s.body ? { body: stripEmDashes(s.body) } : {}),
          ...(Array.isArray(s.points) ? { points: s.points.map((p) => stripEmDashes(p)) } : {}),
          ...(s.source ? { source: stripEmDashes(s.source) } : {}),
        };
      })
    : [];
  const computedTags = autoGenerateCardTags({
    title: normalizedTitle,
    question: normalizedQuestion,
    category: normalizedCategory,
    options: normalizedOptions,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    context: normalizedContext,
    narrative: normalizedNarrative,
  });
  return {
    ...raw,
    category: normalizedCategory,
    title: normalizedTitle,
    context: normalizedContext,
    question: normalizedQuestion,
    options: normalizedOptions,
    allowMultiple: Boolean(raw.allowMultiple),
    slides: normalizedSlides,
    tags: computedTags,
    isSensitive: Boolean(raw.isSensitive),
    narrative: normalizedNarrative,
    research: normalizedResearch,
    generationError: raw.generationError ?? null,
    coverImageAlt: raw.coverImageAlt ?? null,
    coverPhotoStatus:
      raw.coverPhotoStatus ?? (raw.coverImageUrl ? 'ready' : 'missing'),
    coverPhotoError: raw.coverPhotoError ?? null,
    pairedCardId: raw.pairedCardId ?? null,
    pairRole: raw.pairRole ?? null,
    suggestedByNickname: raw.suggestedByNickname ?? null,
    suggestionId: raw.suggestionId ?? null,
  };
}

async function notifyAndRewardPublishedSuggestion(card: DebatePollCardRecord): Promise<void> {
  if (!card.suggestionId) return;
  try {
    const res = await markTopicSuggestionPublished(card.suggestionId, card.id, card.slug);
    if (res.newlyPublished && res.record) {
      grantPublishedSuggestionReward({
        userId: res.record.userId,
        anonymousId: res.record.anonymousId,
        suggestionId: res.record.id,
        title: res.record.title || card.title,
      });
    }
  } catch {
    // non-fatal
  }
}

async function ensureDebateDbLoaded(): Promise<void> {
  if (dbLoaded) return;
  if (dbLoadPromise) return dbLoadPromise;

  dbLoadPromise = (async () => {
    try {
      const fromKv = await getAdminKvSetting<Partial<PersistedDebateDatabase> | null>(
        KV_STORE_KEY,
        null
      );
      if (fromKv && typeof fromKv === 'object') {
        let needsOptionMigrationPersist = false;
        memoryDb.cards = Array.isArray(fromKv.cards)
          ? fromKv.cards.map((rawCard) => {
              const normalized = normalizeLoadedCard(rawCard);
              if (
                Array.isArray(rawCard.options) &&
                normalized.options.some((o, idx) => o.label !== rawCard.options[idx]?.label)
              ) {
                needsOptionMigrationPersist = true;
              }
              return normalized;
            })
          : [];
        memoryDb.votes = Array.isArray(fromKv.votes) ? fromKv.votes : [];
        memoryDb.behaviorVotes = Array.isArray(fromKv.behaviorVotes) ? fromKv.behaviorVotes : [];
        memoryDb.settings = mergeSettings(fromKv.settings);
        memoryDb.pollOfTheDayId = fromKv.pollOfTheDayId ?? null;
        memoryDb.koleksiSeenAt =
          fromKv.koleksiSeenAt && typeof fromKv.koleksiSeenAt === 'object'
            ? { ...fromKv.koleksiSeenAt }
            : {};
        dbLoaded = true;
        if (needsOptionMigrationPersist) schedulePersist();
        return;
      }
    } catch (err) {
      console.warn('[DebatePollStore] KV load failed, trying disk mirror:', err);
    }

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedDebateDatabase>;
        let needsOptionMigrationPersist = false;
        memoryDb.cards = Array.isArray(parsed.cards)
          ? parsed.cards.map((rawCard) => {
              const normalized = normalizeLoadedCard(rawCard);
              if (
                Array.isArray(rawCard.options) &&
                normalized.options.some((o, idx) => o.label !== rawCard.options[idx]?.label)
              ) {
                needsOptionMigrationPersist = true;
              }
              return normalized;
            })
          : [];
        memoryDb.votes = Array.isArray(parsed.votes) ? parsed.votes : [];
        memoryDb.behaviorVotes = Array.isArray(parsed.behaviorVotes) ? parsed.behaviorVotes : [];
        memoryDb.settings = mergeSettings(parsed.settings);
        memoryDb.pollOfTheDayId = parsed.pollOfTheDayId ?? null;
        memoryDb.koleksiSeenAt =
          parsed.koleksiSeenAt && typeof parsed.koleksiSeenAt === 'object'
            ? { ...parsed.koleksiSeenAt }
            : {};
        if (needsOptionMigrationPersist) schedulePersist();
      }
    } catch (err) {
      console.warn('[DebatePollStore] Disk load failed, starting fresh:', err);
    }

    dbLoaded = true;
  })();

  return dbLoadPromise;
}

function flushDiskSync(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memoryDb, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.warn('[DebatePollStore] Disk persist failed:', err);
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushDiskSync();
    void saveAdminKvSetting(KV_STORE_KEY, memoryDb).catch((err) => {
      console.warn('[DebatePollStore] KV persist failed:', err);
    });
  }, 150);
}

async function persistImmediately(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  flushDiskSync();
  await saveAdminKvSetting(KV_STORE_KEY, memoryDb).catch((err) => {
    console.warn('[DebatePollStore] Immediate KV persist failed:', err);
  });
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

// ============================================================
// BAGIAN 0 — EXPORT BASELINE CSV & PURGE OLD NEWS CONTENT
// ============================================================

export async function ensureBagian0BaselineExportAndPurge(force = false): Promise<BaselineExportRecord | null> {
  await ensureDebateDbLoaded();

  const alreadyDone = await getAdminKvSetting<{ done: boolean; at: string } | null>(
    KV_BAGIAN0_DONE_KEY,
    null
  );
  if (alreadyDone?.done && !force) {
    return (await getAdminKvSetting<BaselineExportRecord | null>(KV_BASELINE_KEY, null)) ?? null;
  }

  const [articles, stats] = await Promise.all([listAdminArticles(), listArticleStats()]);
  const oldVotes = getAllPollVotes();

  // Tally votes by article/poll id
  const voteCountsByPoll = new Map<string, number>();
  for (const v of oldVotes) {
    if (v.is_suspicious) continue;
    voteCountsByPoll.set(v.poll_id, (voteCountsByPoll.get(v.poll_id) ?? 0) + 1);
  }

  const statsMap = new Map(stats.map((s) => [s.articleId, s]));
  const header = 'id,judul,kategori,impresi,jumlah_vote,vote_rate';
  const rows: string[] = [];

  for (const art of articles) {
    const st = statsMap.get(art.id);
    const impressions = st?.views ?? 0;
    const pollVotes =
      (voteCountsByPoll.get(art.id) ?? 0) +
      Object.values(st?.pollVotes ?? {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
    const voteRate = impressions > 0 ? Number(((pollVotes / impressions) * 100).toFixed(2)) : 0;
    rows.push(
      [
        escapeCsvCell(art.id),
        escapeCsvCell(art.title),
        escapeCsvCell(art.editorialCategory || art.category),
        escapeCsvCell(impressions),
        escapeCsvCell(pollVotes),
        escapeCsvCell(`${voteRate}%`),
      ].join(',')
    );
  }

  const csv = [header, ...rows].join('\r\n');

  // Purge ALL old news articles, stats, slides, and old news poll votes
  const purgedArticles = await purgeAllNewsContent();
  const purgedVotes = clearAllPollVotesAndArticleRefs();
  resetPollModerationMemory();

  // Pause old auto content engine config so it never runs automatically
  const existingAutoCfg = await getAdminKvSetting<Record<string, unknown> | null>(
    AUTO_CONTENT_CONFIG_KV_KEY,
    null
  );
  if (existingAutoCfg && typeof existingAutoCfg === 'object') {
    await saveAdminKvSetting(AUTO_CONTENT_CONFIG_KV_KEY, { ...existingAutoCfg, paused: true });
  } else {
    await saveAdminKvSetting(AUTO_CONTENT_CONFIG_KV_KEY, { paused: true });
  }

  const snapshot: BaselineExportRecord = {
    exportedAt: new Date().toISOString(),
    rowCount: rows.length,
    csv,
    purgedArticlesCount: purgedArticles.deletedAdminArticles,
    purgedVotesCount: purgedVotes.deletedVotesCount,
  };

  await saveAdminKvSetting(KV_BASELINE_KEY, snapshot);
  await saveAdminKvSetting(KV_BAGIAN0_DONE_KEY, { done: true, at: snapshot.exportedAt });

  console.log(
    `[Bagian 0] Baseline exported (${rows.length} rows), purged ${purgedArticles.deletedAdminArticles} old news articles & ${purgedVotes.deletedVotesCount} old votes. Auto news engine disabled.`
  );
  return snapshot;
}

export async function getBaselineCsvSnapshot(): Promise<BaselineExportRecord | null> {
  return (await getAdminKvSetting<BaselineExportRecord | null>(KV_BASELINE_KEY, null)) ?? null;
}

// ============================================================
// ADMIN SETTINGS & IMAGE USAGE TRACKING
// ============================================================

export async function getDebateAdminSettings(): Promise<DebateAdminSettings> {
  await ensureDebateDbLoaded();
  return memoryDb.settings;
}

export async function updateDebateAdminSettings(
  patch: Partial<DebateAdminSettings> & {
    COMPANY_LEGAL_NAME?: string;
    BRAND_CONTACT_EMAIL?: string;
    PILOT_SLOTS_LEFT?: number;
  }
): Promise<DebateAdminSettings> {
  await ensureDebateDbLoaded();
  const normalizedPatch: Partial<DebateAdminSettings> = { ...patch };
  if (
    typeof patch.companyLegalName !== 'string' &&
    typeof patch.COMPANY_LEGAL_NAME === 'string'
  ) {
    normalizedPatch.companyLegalName = patch.COMPANY_LEGAL_NAME;
  }
  if (
    typeof patch.brandContactEmail !== 'string' &&
    typeof patch.BRAND_CONTACT_EMAIL === 'string'
  ) {
    normalizedPatch.brandContactEmail = patch.BRAND_CONTACT_EMAIL;
  }
  if (
    typeof patch.pilotSlotsLeft !== 'number' &&
    typeof patch.PILOT_SLOTS_LEFT === 'number'
  ) {
    normalizedPatch.pilotSlotsLeft = patch.PILOT_SLOTS_LEFT;
  }
  const next = mergeSettings({
    ...memoryDb.settings,
    ...normalizedPatch,
    imageMonthlyStats: memoryDb.settings.imageMonthlyStats,
  });
  // Keep ringan + insight = 100
  if (typeof patch.ringanRatioPct === 'number') {
    next.ringanRatioPct = Math.max(0, Math.min(100, Math.round(patch.ringanRatioPct)));
    next.insightRatioPct = 100 - next.ringanRatioPct;
  } else if (typeof patch.insightRatioPct === 'number') {
    next.insightRatioPct = Math.max(0, Math.min(100, Math.round(patch.insightRatioPct)));
    next.ringanRatioPct = 100 - next.insightRatioPct;
  }
  memoryDb.settings = next;
  await persistImmediately();
  return next;
}

export async function recordAiImageGenerationCost(imageCount: number): Promise<void> {
  await ensureDebateDbLoaded();
  if (imageCount <= 0) return;
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prev = memoryDb.settings.imageMonthlyStats[monthKey] ?? { count: 0, estimatedUsd: 0 };
  const cost = Number((imageCount * memoryDb.settings.imageCostPerPhotoUsd).toFixed(4));
  memoryDb.settings.imageMonthlyStats[monthKey] = {
    count: prev.count + imageCount,
    estimatedUsd: Number((prev.estimatedUsd + cost).toFixed(4)),
  };
  schedulePersist();
}

// ============================================================
// CARD CRUD, SCHEDULER & BULK IMPORT
// ============================================================

export function getCardVoteCountMap(): Map<string, number> {
  const testCardIds = new Set(memoryDb.cards.filter((c) => c.isTest).map((c) => c.id));
  const counts = new Map<string, number>();
  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    if (v.isAdminOrTest && !testCardIds.has(v.cardId)) continue;
    counts.set(v.cardId, (counts.get(v.cardId) ?? 0) + 1);
  }
  return counts;
}

export async function listAllDebateCards(): Promise<
  Array<DebatePollCardRecord & { totalVotes: number; voteRatePct: number }>
> {
  await ensureDebateDbLoaded();
  const voteMap = getCardVoteCountMap();
  return memoryDb.cards
    .map((c) => {
      const totalVotes = voteMap.get(c.id) ?? 0;
      const voteRatePct =
        c.impressions > 0 ? Number(((totalVotes / c.impressions) * 100).toFixed(1)) : 0;
      return {
        ...c,
        isPollOfTheDay: c.id === memoryDb.pollOfTheDayId || c.isPollOfTheDay,
        totalVotes,
        voteRatePct,
      };
    })
    .sort((a, b) => {
      if (a.isPollOfTheDay && !b.isPollOfTheDay) return -1;
      if (!a.isPollOfTheDay && b.isPollOfTheDay) return 1;
      return (b.publishedAt || b.updatedAt).localeCompare(a.publishedAt || a.updatedAt);
    });
}

export async function getDebateCardById(id: string): Promise<DebatePollCardRecord | null> {
  await ensureDebateDbLoaded();
  return memoryDb.cards.find((c) => c.id === id) ?? null;
}

export async function getDebateCardBySlugOrId(slugOrId: string): Promise<DebatePollCardRecord | null> {
  await ensureDebateDbLoaded();
  const q = slugOrId.trim().toLowerCase();
  return (
    memoryDb.cards.find(
      (c) =>
        (c.status === 'published' || c.status === 'archived') &&
        (c.id.toLowerCase() === q || c.slug.toLowerCase() === q)
    ) ?? null
  );
}

export interface SaveDebateCardInput {
  title: string;
  category: string;
  context: string;
  narrative?: string;
  question: string;
  options: Array<{ id?: string; label: string }>;
  allowMultiple?: boolean;
  isScale?: boolean;
  research?: DebateCardResearch | null;
  generationError?: string | null;
  coverImageUrl?: string | null;
  coverImagePrompt?: string | null;
  coverImageAlt?: string | null;
  coverNeedsPhoto?: boolean;
  coverPhotoStatus?: CoverPhotoStatus;
  coverPhotoError?: string | null;
  coverIsAiGenerated?: boolean;
  slides?: DebatePollCardRecord['slides'];
  isSponsored?: boolean;
  sponsorName?: string | null;
  isSensitive?: boolean;
  status?: DebateCardStatus;
  scheduledAt?: string | null;
  isPollOfTheDay?: boolean;
  // Internal fields
  tujuanInsight?: string;
  jenisKartu?: 'RINGAN' | 'INSIGHT';
  kategoriIndustri?: string;
  pertanyaanPerilakuTerkait?: DebatePollCardRecord['pertanyaanPerilakuTerkait'];
  pairedCardId?: string | null;
  pairRole?: DebatePairRole | null;
  tags?: string[];
  suggestedByNickname?: string | null;
  suggestionId?: string | null;
  factCheckApproved?: boolean;
  isTest?: boolean;
}

function syncBidirectionalCardPair(cardId: string, nextPairedCardId: string | null): void {
  const cleanTargetId =
    nextPairedCardId && nextPairedCardId !== cardId ? nextPairedCardId.trim() : null;

  // Clear old reciprocal pointers from other cards pointing to cardId
  for (const c of memoryDb.cards) {
    if (c.id !== cardId && c.pairedCardId === cardId && c.id !== cleanTargetId) {
      c.pairedCardId = null;
    }
  }

  if (cleanTargetId) {
    const target = memoryDb.cards.find((c) => c.id === cleanTargetId);
    if (target) {
      // Clear any previous partner of target
      if (target.pairedCardId && target.pairedCardId !== cardId) {
        const prevPartner = memoryDb.cards.find((c) => c.id === target.pairedCardId);
        if (prevPartner && prevPartner.pairedCardId === target.id) {
          prevPartner.pairedCardId = null;
        }
      }
      target.pairedCardId = cardId;
    }
  }
}

function normalizeOptions(
  raw: Array<{ id?: string; label: string; optionIcon?: string }>,
  category?: string
): Array<{ id: string; label: string; optionIcon: string }> {
  const letters = ['A', 'B', 'C', 'D'];
  return raw
    .map((o, i) => {
      const label = sanitizeOptionLabel(String(o.label || ''));
      const optionIcon =
        normalizeOptionIconName(o.optionIcon) ?? inferOptionIconName(label, category, i);
      return {
        id:
          (o.id && /^[A-D]$/i.test(o.id.trim()) ? o.id.trim().toUpperCase() : letters[i]) ||
          `O${i + 1}`,
        label,
        optionIcon,
      };
    })
    .filter((o) => o.label.length > 0)
    .slice(0, 4);
}

export async function createDebateCard(
  input: SaveDebateCardInput,
  actorEmail: string
): Promise<DebatePollCardRecord> {
  await ensureDebateDbLoaded();

  const cleanTitle = toSentenceCaseTitle(stripEmojisFromText(input.title || ''));
  const cleanCategory = normalizeDebateCategory(
    input.category || 'Makanan & Kebiasaan',
    memoryDb.settings.categories
  );
  const cleanContext = stripEmojisFromText(input.context || '');
  const cleanNarrative = stripEmojisFromText(input.narrative ?? input.context ?? '');
  const cleanQuestion = toSentenceCaseTitle(stripEmojisFromText(input.question || ''));
  const options = normalizeOptions(input.options || [], cleanCategory);
  const research = input.research ?? null;

  // ZERO fake template slides: build slides ONLY from real research if provided, else keep explicit slides or empty [].
  const slides =
    Array.isArray(input.slides) && input.slides.length > 0
      ? input.slides
      : research && research.argumenPerOpsi.length >= 2
        ? buildSlidesFromResearch({
            title: cleanTitle,
            narrative: cleanNarrative,
            research,
            options,
          })
        : [];

  const status: DebateCardStatus = input.status || 'draft';

  const validation = validateDebateCard({
    title: cleanTitle,
    context: cleanContext,
    narrative: cleanNarrative,
    question: cleanQuestion,
    options,
    research,
    slides,
    coverImageUrl: input.coverImageUrl ?? null,
    jenisKartu: input.jenisKartu || 'RINGAN',
    tujuanInsight: input.tujuanInsight,
    pertanyaanPerilakuTerkait: input.pertanyaanPerilakuTerkait ?? null,
    sponsorName: input.sponsorName ?? null,
    targetStatus: status,
    factCheckApproved: Boolean(input.factCheckApproved),
    isNewPublish: status === 'published' || status === 'scheduled',
  });

  if (status === 'failed') {
    const saraBlocker = validation.blockers.find((b) => b.code === 'BLOCK_SARA_OR_POLITICS');
    if (saraBlocker) {
      throw new Error(saraBlocker.message);
    }
  } else if (validation.blockers.length > 0) {
    throw new Error(validation.blockers[0].message);
  }

  const nowIso = new Date().toISOString();
  const id = `poll-${crypto.randomUUID().slice(0, 12)}`;
  const coverUrl = input.coverImageUrl || null;
  const coverPhotoStatus: CoverPhotoStatus =
    input.coverPhotoStatus ??
    (coverUrl ? 'ready' : input.coverPhotoError ? 'failed' : 'missing');

  const card: DebatePollCardRecord = {
    id,
    slug: generateDebateSlug(cleanTitle, id),
    category: cleanCategory,
    title: cleanTitle,
    context: cleanContext,
    narrative: cleanNarrative,
    question: cleanQuestion,
    options,
    allowMultiple: Boolean(input.allowMultiple),
    isScale: Boolean(input.isScale),
    research,
    generationError: status === 'failed' ? input.generationError || 'Gagal dibuat oleh AI.' : null,
    coverImageUrl: coverUrl,
    coverImagePrompt: input.coverImagePrompt || null,
    coverImageAlt: input.coverImageAlt?.trim() || null,
    coverNeedsPhoto: !coverUrl,
    coverPhotoStatus,
    coverPhotoError: coverUrl ? null : input.coverPhotoError || null,
    coverIsAiGenerated: input.coverIsAiGenerated ?? Boolean(coverUrl),
    slides,
    isSponsored: Boolean(input.isSponsored && input.sponsorName?.trim()),
    sponsorName: input.isSponsored ? (input.sponsorName?.trim().slice(0, 60) || null) : null,
    isSensitive: Boolean(input.isSensitive),
    status,
    scheduledAt: status === 'scheduled' ? input.scheduledAt || null : null,
    publishedAt: status === 'published' ? nowIso : null,
    isPollOfTheDay: status === 'published' ? Boolean(input.isPollOfTheDay) : false,
    impressions: 0,
    sharesCount: 0,
    savesCount: 0,
    tujuanInsight: String(input.tujuanInsight || '').trim().slice(0, 280),
    jenisKartu: input.jenisKartu === 'INSIGHT' ? 'INSIGHT' : 'RINGAN',
    kategoriIndustri: String(input.kategoriIndustri || 'Lainnya').trim(),
    pertanyaanPerilakuTerkait: input.pertanyaanPerilakuTerkait ?? null,
    pairedCardId: input.pairedCardId ? String(input.pairedCardId).trim() : null,
    pairRole: input.pairRole ?? null,
    tags: autoGenerateCardTags({
      title: cleanTitle,
      question: cleanQuestion,
      category: cleanCategory,
      options,
      tags: input.tags,
      context: cleanContext,
      narrative: cleanNarrative,
    }),
    suggestedByNickname: input.suggestedByNickname
      ? String(input.suggestedByNickname).trim().slice(0, 30)
      : null,
    suggestionId: input.suggestionId ? String(input.suggestionId).trim().slice(0, 60) : null,
    factCheckApproved: Boolean(input.factCheckApproved),
    ...(input.isTest ? { isTest: true } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
    createdBy: actorEmail,
  };

  if (card.isPollOfTheDay) {
    for (const existing of memoryDb.cards) existing.isPollOfTheDay = false;
    memoryDb.pollOfTheDayId = card.id;
  }

  memoryDb.cards.unshift(card);
  if (card.pairedCardId) {
    syncBidirectionalCardPair(card.id, card.pairedCardId);
  }
  await persistImmediately();
  if (card.status === 'published' && card.suggestionId) {
    void notifyAndRewardPublishedSuggestion(card);
  }
  return card;
}

export async function updateDebateCard(
  id: string,
  input: Partial<SaveDebateCardInput>
): Promise<{ card: DebatePollCardRecord; lockedQuestionAndOptions: boolean }> {
  await ensureDebateDbLoaded();
  const idx = memoryDb.cards.findIndex((c) => c.id === id);
  if (idx === -1) {
    throw new Error('Kartu polling tidak ditemukan.');
  }

  const existing = memoryDb.cards[idx];
  const existingVotes = getCardVoteCountMap().get(id) ?? 0;
  const isLocked = existingVotes > 0;

  // Bagian 3c: Once a card has votes > 0, LOCK question & options!
  const nextTitle =
    input.title !== undefined
      ? toSentenceCaseTitle(stripEmojisFromText(input.title))
      : existing.title;
  const nextCategory =
    input.category !== undefined
      ? normalizeDebateCategory(input.category, memoryDb.settings.categories)
      : existing.category;
  const nextContext =
    input.context !== undefined ? stripEmojisFromText(input.context) : existing.context;
  const nextNarrative =
    input.narrative !== undefined
      ? stripEmojisFromText(input.narrative)
      : input.context !== undefined
        ? stripEmojisFromText(input.context)
        : existing.narrative || existing.context;
  const nextQuestion = isLocked
    ? existing.question
    : input.question !== undefined
      ? toSentenceCaseTitle(stripEmojisFromText(input.question))
      : existing.question;
  const nextOptions = isLocked
    ? existing.options
    : input.options !== undefined
      ? normalizeOptions(input.options, nextCategory)
      : existing.options;

  const nextResearch = input.research !== undefined ? input.research : existing.research;
  const nextSlides =
    Array.isArray(input.slides)
      ? input.slides
      : existing.slides;
  const nextJenis = input.jenisKartu ?? existing.jenisKartu;
  const nextBehavior =
    input.pertanyaanPerilakuTerkait !== undefined
      ? input.pertanyaanPerilakuTerkait
      : existing.pertanyaanPerilakuTerkait;
  const nextStatus: DebateCardStatus = input.status ?? existing.status;

  const nextCoverUrl =
    input.coverImageUrl !== undefined ? input.coverImageUrl : existing.coverImageUrl;

  const validation = validateDebateCard({
    title: nextTitle,
    context: nextContext,
    narrative: nextNarrative,
    question: nextQuestion,
    options: nextOptions,
    research: nextResearch,
    slides: nextSlides,
    coverImageUrl: nextCoverUrl,
    jenisKartu: nextJenis,
    tujuanInsight: input.tujuanInsight ?? existing.tujuanInsight,
    pertanyaanPerilakuTerkait: nextBehavior,
    sponsorName: input.sponsorName ?? existing.sponsorName,
    targetStatus: nextStatus,
    factCheckApproved:
      input.factCheckApproved !== undefined
        ? Boolean(input.factCheckApproved)
        : Boolean(existing.factCheckApproved),
    isNewPublish:
      existing.status !== 'published' && (nextStatus === 'published' || nextStatus === 'scheduled'),
  });

  if (nextStatus === 'failed' || nextStatus === 'archived') {
    const saraBlocker = validation.blockers.find((b) => b.code === 'BLOCK_SARA_OR_POLITICS');
    if (saraBlocker) throw new Error(saraBlocker.message);
  } else if (validation.blockers.length > 0) {
    throw new Error(validation.blockers[0].message);
  }

  const nowIso = new Date().toISOString();
  const nextCoverPhotoError =
    nextCoverUrl
      ? null
      : input.coverPhotoError !== undefined
        ? input.coverPhotoError
        : existing.coverPhotoError;
  const nextCoverPhotoStatus: CoverPhotoStatus =
    input.coverPhotoStatus !== undefined
      ? input.coverPhotoStatus
      : nextCoverUrl
        ? 'ready'
        : nextCoverPhotoError
          ? 'failed'
          : 'missing';

  const updated: DebatePollCardRecord = {
    ...existing,
    category: nextCategory,
    title: nextTitle,
    context: nextContext,
    narrative: nextNarrative,
    question: nextQuestion,
    options: nextOptions,
    allowMultiple:
      input.allowMultiple !== undefined
        ? Boolean(input.allowMultiple)
        : Boolean(existing.allowMultiple),
    isScale: input.isScale !== undefined ? Boolean(input.isScale) : existing.isScale,
    research: nextResearch,
    generationError:
      nextStatus === 'failed'
        ? input.generationError ?? existing.generationError ?? 'Gagal dibuat oleh AI.'
        : input.generationError !== undefined
          ? input.generationError
          : null,
    coverImageUrl: nextCoverUrl,
    coverImagePrompt:
      input.coverImagePrompt !== undefined ? input.coverImagePrompt : existing.coverImagePrompt,
    coverImageAlt:
      input.coverImageAlt !== undefined
        ? input.coverImageAlt?.trim() || null
        : existing.coverImageAlt ?? null,
    coverNeedsPhoto: !nextCoverUrl,
    coverPhotoStatus: nextCoverPhotoStatus,
    coverPhotoError: nextCoverPhotoError,
    coverIsAiGenerated:
      input.coverIsAiGenerated !== undefined
        ? Boolean(input.coverIsAiGenerated)
        : existing.coverIsAiGenerated,
    slides: nextSlides,
    isSponsored:
      input.isSponsored !== undefined ? Boolean(input.isSponsored) : existing.isSponsored,
    sponsorName:
      input.sponsorName !== undefined
        ? input.sponsorName?.trim().slice(0, 60) || null
        : existing.sponsorName,
    isSensitive:
      input.isSensitive !== undefined ? Boolean(input.isSensitive) : Boolean(existing.isSensitive),
    status: nextStatus,
    scheduledAt:
      nextStatus === 'scheduled'
        ? input.scheduledAt ?? existing.scheduledAt
        : null,
    publishedAt:
      nextStatus === 'published'
        ? existing.publishedAt || nowIso
        : existing.publishedAt,
    isPollOfTheDay:
      input.isPollOfTheDay !== undefined ? Boolean(input.isPollOfTheDay) : existing.isPollOfTheDay,
    tujuanInsight:
      input.tujuanInsight !== undefined
        ? String(input.tujuanInsight).trim().slice(0, 280)
        : existing.tujuanInsight,
    jenisKartu: nextJenis,
    kategoriIndustri:
      input.kategoriIndustri !== undefined
        ? String(input.kategoriIndustri).trim()
        : existing.kategoriIndustri,
    pertanyaanPerilakuTerkait: nextBehavior,
    pairedCardId:
      input.pairedCardId !== undefined
        ? input.pairedCardId && input.pairedCardId !== id
          ? String(input.pairedCardId).trim()
          : null
        : existing.pairedCardId ?? null,
    pairRole:
      input.pairRole !== undefined ? input.pairRole : existing.pairRole ?? null,
    tags: autoGenerateCardTags({
      title: nextTitle,
      question: nextQuestion,
      category: nextCategory,
      options: nextOptions,
      tags: input.tags !== undefined ? input.tags : existing.tags,
      context: nextContext,
      narrative: nextNarrative,
    }),
    suggestedByNickname:
      input.suggestedByNickname !== undefined
        ? input.suggestedByNickname?.trim().slice(0, 30) || null
        : existing.suggestedByNickname ?? null,
    suggestionId:
      input.suggestionId !== undefined
        ? input.suggestionId?.trim().slice(0, 60) || null
        : existing.suggestionId ?? null,
    factCheckApproved:
      input.factCheckApproved !== undefined
        ? Boolean(input.factCheckApproved)
        : Boolean(existing.factCheckApproved),
    ...(input.isTest !== undefined
      ? input.isTest
        ? { isTest: true }
        : {}
      : existing.isTest
        ? { isTest: true }
        : {}),
    updatedAt: nowIso,
  };

  if (updated.isPollOfTheDay) {
    for (const c of memoryDb.cards) c.isPollOfTheDay = false;
    updated.isPollOfTheDay = true;
    memoryDb.pollOfTheDayId = updated.id;
  }

  updated.stickerUrl = existing.stickerUrl ?? null;
  updated.stickerUrl2x = existing.stickerUrl2x ?? null;
  updated.stickerIsFallback = Boolean(existing.stickerIsFallback);
  updated.stickerFallbackReason = existing.stickerFallbackReason ?? null;
  updated.stickerGeneratedAt = existing.stickerGeneratedAt ?? null;
  updated.stickerError = existing.stickerError ?? null;

  memoryDb.cards[idx] = updated;
  if (input.pairedCardId !== undefined) {
    syncBidirectionalCardPair(updated.id, updated.pairedCardId ?? null);
  }
  await persistImmediately();
  if (updated.status === 'published' && updated.suggestionId) {
    void notifyAndRewardPublishedSuggestion(updated);
  }
  return { card: updated, lockedQuestionAndOptions: isLocked };
}

export async function duplicateDebateCard(
  id: string,
  actorEmail: string
): Promise<DebatePollCardRecord> {
  await ensureDebateDbLoaded();
  const src = memoryDb.cards.find((c) => c.id === id);
  if (!src) throw new Error('Kartu polling tidak ditemukan.');
  return createDebateCard(
    {
      title: `${src.title} (Salinan)`.slice(0, 80),
      category: src.category,
      context: src.context,
      narrative: src.narrative,
      question: src.question,
      options: src.options.map((o) => ({ ...o })),
      isScale: src.isScale,
      research: src.research
        ? {
            ...src.research,
            fakta: src.research.fakta.map((f) => ({ ...f })),
            argumenPerOpsi: src.research.argumenPerOpsi.map((a) => ({
              ...a,
              alasan: [...a.alasan],
            })),
            takeaway: [...src.research.takeaway],
          }
        : null,
      coverImageUrl: src.coverImageUrl,
      coverImagePrompt: src.coverImagePrompt,
      coverPhotoStatus: src.coverPhotoStatus,
      coverPhotoError: src.coverPhotoError,
      coverIsAiGenerated: src.coverIsAiGenerated,
      slides: src.slides.map((s) => ({ ...s, points: s.points ? [...s.points] : undefined })),
      isSponsored: src.isSponsored,
      sponsorName: src.sponsorName,
      isSensitive: Boolean(src.isSensitive),
      status: 'draft',
      tujuanInsight: src.tujuanInsight,
      jenisKartu: src.jenisKartu,
      kategoriIndustri: src.kategoriIndustri,
      pertanyaanPerilakuTerkait: src.pertanyaanPerilakuTerkait
        ? {
            ...src.pertanyaanPerilakuTerkait,
            options: src.pertanyaanPerilakuTerkait.options.map((o) => ({ ...o })),
          }
        : null,
    },
    actorEmail
  );
}

export async function archiveDebateCard(id: string): Promise<DebatePollCardRecord> {
  const { card } = await updateDebateCard(id, { status: 'archived', isPollOfTheDay: false });
  if (memoryDb.pollOfTheDayId === id) {
    memoryDb.pollOfTheDayId = null;
    await persistImmediately();
  }
  return card;
}

export async function deleteTestDebateCard(
  id: string
): Promise<{ ok: boolean; statusCode: number; error?: string; removedVotes?: number }> {
  await ensureDebateDbLoaded();
  const idx = memoryDb.cards.findIndex((c) => c.id === id);
  if (idx === -1) {
    return { ok: false, statusCode: 404, error: 'Kartu tidak ditemukan.' };
  }
  const card = memoryDb.cards[idx];
  if (!card.isTest) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Hanya kartu uji (isTest) yang boleh dihapus permanen. Gunakan arsip untuk kartu publik.',
    };
  }
  memoryDb.cards.splice(idx, 1);
  const votesBefore = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => v.cardId !== id);
  memoryDb.behaviorVotes = memoryDb.behaviorVotes.filter((bv) => bv.cardId !== id);
  const removedVotes = votesBefore - memoryDb.votes.length;
  if (memoryDb.pollOfTheDayId === id) {
    memoryDb.pollOfTheDayId = null;
  }
  await persistImmediately();
  await purgeAnalyticsEventsForTestCard(id).catch(() => {});
  return { ok: true, statusCode: 200, removedVotes };
}

export async function setPollOfTheDayCard(id: string): Promise<DebatePollCardRecord> {
  await ensureDebateDbLoaded();
  const card = memoryDb.cards.find((c) => c.id === id);
  if (!card) throw new Error('Kartu polling tidak ditemukan.');
  if (card.status === 'failed') {
    throw new Error('Kartu berstatus "Gagal dibuat" tidak boleh diterbitkan. Klik "Coba lagi" terlebih dahulu.');
  }
  const check = validateDebateCard({
    title: card.title,
    context: card.context,
    narrative: card.narrative,
    question: card.question,
    options: card.options,
    research: card.research,
    slides: card.slides,
    coverImageUrl: card.coverImageUrl,
    jenisKartu: card.jenisKartu,
    tujuanInsight: card.tujuanInsight,
    pertanyaanPerilakuTerkait: card.pertanyaanPerilakuTerkait,
    sponsorName: card.sponsorName,
    targetStatus: 'published',
  });
  if (check.blockers.length > 0) {
    throw new Error(check.blockers[0].message);
  }

  for (const c of memoryDb.cards) c.isPollOfTheDay = false;
  card.isPollOfTheDay = true;
  if (card.status !== 'published') {
    card.status = 'published';
    card.publishedAt = card.publishedAt || new Date().toISOString();
  }
  card.updatedAt = new Date().toISOString();
  memoryDb.pollOfTheDayId = card.id;
  await persistImmediately();
  if (card.suggestionId) {
    void notifyAndRewardPublishedSuggestion(card);
  }
  return card;
}

/**
 * Compute WIB auto-schedule slots (UTC+7) starting from next available slot.
 */
function buildAutoScheduleTimestamps(
  count: number,
  perDay: number,
  wibHours: string[]
): string[] {
  const hours = wibHours
    .map((h) => {
      const m = /^(\d{1,2})[:.](\d{2})$/.exec(h.trim());
      if (!m) return null;
      return { hh: Math.min(23, Number(m[1])), mm: Math.min(59, Number(m[2])) };
    })
    .filter((x): x is { hh: number; mm: number } => Boolean(x));

  const effectiveHours =
    hours.length > 0
      ? hours.slice(0, Math.max(1, perDay))
      : [
          { hh: 7, mm: 0 },
          { hh: 11, mm: 0 },
          { hh: 15, mm: 0 },
          { hh: 19, mm: 0 },
          { hh: 21, mm: 0 },
        ];

  const nowMs = Date.now();
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const nowWib = new Date(nowMs + WIB_OFFSET_MS);
  let dayCursor = new Date(
    Date.UTC(nowWib.getUTCFullYear(), nowWib.getUTCMonth(), nowWib.getUTCDate())
  );

  const slots: string[] = [];
  let safety = 0;
  while (slots.length < count && safety < 365) {
    safety += 1;
    for (const slot of effectiveHours) {
      if (slots.length >= count) break;
      const utcMs =
        dayCursor.getTime() +
        (slot.hh * 60 + slot.mm) * 60 * 1000 -
        WIB_OFFSET_MS;
      if (utcMs > nowMs + 60_000) {
        slots.push(new Date(utcMs).toISOString());
      }
    }
    dayCursor = new Date(dayCursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return slots;
}

export async function bulkCreateDebateCards(params: {
  items: SaveDebateCardInput[];
  mode: 'draft' | 'auto_schedule' | 'publish_now';
  perDay?: number;
  wibHours?: string[];
  actorEmail: string;
}): Promise<{
  created: DebatePollCardRecord[];
  skipped: Array<{ title: string; reason: string }>;
}> {
  await ensureDebateDbLoaded();
  const settings = memoryDb.settings;
  const perDay = params.perDay ?? settings.defaultDailyScheduleCount;
  const wibHours =
    params.wibHours && params.wibHours.length > 0
      ? params.wibHours
      : settings.defaultScheduleWibHours;

  const scheduleSlots =
    params.mode === 'auto_schedule'
      ? buildAutoScheduleTimestamps(params.items.length, perDay, wibHours)
      : [];

  const created: DebatePollCardRecord[] = [];
  const skipped: Array<{ title: string; reason: string }> = [];

  for (let i = 0; i < params.items.length; i++) {
    const item = params.items[i];
    try {
      const isFailedItem = item.status === 'failed' || Boolean(item.generationError);
      const status: DebateCardStatus = isFailedItem
        ? 'failed'
        : params.mode === 'publish_now'
          ? 'published'
          : params.mode === 'auto_schedule'
            ? 'scheduled'
            : 'draft';
      const card = await createDebateCard(
        {
          ...item,
          status,
          scheduledAt: status === 'scheduled' ? scheduleSlots[i] ?? null : null,
        },
        params.actorEmail
      );
      created.push(card);
    } catch (err) {
      skipped.push({
        title: item.title || `Kartu #${i + 1}`,
        reason: err instanceof Error ? err.message : 'Gagal validasi kartu.',
      });
    }
  }

  return { created, skipped };
}

export async function publishDueScheduledDebateCards(): Promise<number> {
  await ensureDebateDbLoaded();
  const nowMs = Date.now();
  let publishedCount = 0;
  for (const card of memoryDb.cards) {
    if (card.status === 'scheduled' && card.scheduledAt) {
      const schedMs = Date.parse(card.scheduledAt);
      if (Number.isFinite(schedMs) && schedMs <= nowMs) {
        card.status = 'published';
        card.publishedAt = new Date(nowMs).toISOString();
        card.updatedAt = card.publishedAt;
        publishedCount += 1;
        if (card.suggestionId) {
          void notifyAndRewardPublishedSuggestion(card);
        }
      }
    }
  }
  if (publishedCount > 0) {
    await persistImmediately();
  }
  return publishedCount;
}

/**
 * Suara Kurioz perk: preview tomorrow's scheduled poll card (or earliest upcoming scheduled card).
 */
export async function getTomorrowPollTeaserCard(): Promise<TomorrowPollTeaser | null> {
  await ensureDebateDbLoaded();
  const nowMs = Date.now();
  const upcoming = memoryDb.cards
    .filter(
      (c) => !c.isTest && c.status === 'scheduled' && c.scheduledAt && Date.parse(c.scheduledAt) > nowMs
    )
    .sort((a, b) => Date.parse(a.scheduledAt || '') - Date.parse(b.scheduledAt || ''));

  const nextScheduled = upcoming[0];
  if (nextScheduled) {
    return {
      cardId: nextScheduled.id,
      title: stripLeakedInternalTitleSuffix(nextScheduled.title),
      category: nextScheduled.category,
      question: nextScheduled.question,
      scheduledAt: nextScheduled.scheduledAt,
      availableAfterEvening: isEveningWib(),
    };
  }

  // Fallback to newest ready draft if no scheduled card exists yet
  const readyDraft = memoryDb.cards.find(
    (c) => !c.isTest && c.status === 'draft' && c.title.trim().length > 0 && c.question.trim().length > 0
  );
  if (!readyDraft) return null;
  return {
    cardId: readyDraft.id,
    title: stripLeakedInternalTitleSuffix(readyDraft.title),
    category: readyDraft.category,
    question: readyDraft.question,
    scheduledAt: null,
    availableAfterEvening: isEveningWib(),
  };
}

export function startDebateCardScheduler(): void {
  if (schedulerInterval) return;
  void publishDueScheduledDebateCards().catch(() => {});
  schedulerInterval = setInterval(() => {
    void publishDueScheduledDebateCards().catch(() => {});
  }, 60_000);
}

export function stopDebateCardScheduler(): void {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
}

// ============================================================
// PUBLIC FEED COMPOSITION (Bagian 2: 70/30 Ringan/Insight, max 2 Insight consecutive)
// ============================================================

export interface PublicVoteSummary {
  totalVotes: number;
  showPercentages: boolean;
  isProvisionalResult: boolean;
  underTenMessage: string | null;
  optionCounts: Record<string, number>;
  optionPercentages: Record<string, number>;
  topOptionIds: string[];
  isTie: boolean;
  isClosed: boolean;
  userChoice: string | null;
  votedAt: number | null;
  undoUsed: boolean;
  locked: boolean;
  segmentHighlight: string | null;
  behaviorFollowUp: DebatePollCardRecord['pertanyaanPerilakuTerkait'];
  userBehaviorChoice: string | null;
}

export function buildPublicVoteSummaryForCard(params: {
  card: DebatePollCardRecord;
  anonymousId?: string | null;
  userId?: string | null;
}): PublicVoteSummary {
  const { card, anonymousId, userId } = params;
  const profile = findReaderProfile(anonymousId, userId);
  const linkedAnons = new Set<string>();
  if (anonymousId) linkedAnons.add(anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = userId || profile?.userId || null;

  const optionCounts: Record<string, number> = {};
  for (const opt of card.options) optionCounts[opt.id] = 0;

  let totalVotes = 0;
  let userVote: DebatePollVoteRecord | null = null;
  const actorVotedCardIds = new Set<string>();

  // Segment buckets for post-vote highlight (age or province)
  const readerAge = profile?.ageRange ?? null;
  const readerProvince = profile?.province ?? null;
  let ageSegTotal = 0;
  const ageSegCounts: Record<string, number> = {};
  let provSegTotal = 0;
  const provSegCounts: Record<string, number> = {};

  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    const isActorVote =
      linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid);
    if (isActorVote) {
      actorVotedCardIds.add(v.cardId);
    }
    if (v.cardId !== card.id) continue;

    if (!userVote && isActorVote) {
      userVote = v;
    }

    // Keep public aggregate counts aligned with Lagi Ramai & Insights by excluding admin/test votes on non-test cards
    if (!card.isTest && v.isAdminOrTest) continue;

    totalVotes += 1;
    optionCounts[v.choice] = (optionCounts[v.choice] ?? 0) + 1;

    // Never include under-18 in segment highlights
    if (readerAge && readerAge !== 'Di bawah 18' && v.ageRange === readerAge) {
      ageSegTotal += 1;
      ageSegCounts[v.choice] = (ageSegCounts[v.choice] ?? 0) + 1;
    }
    if (readerProvince && v.ageRange !== 'Di bawah 18' && v.province === readerProvince) {
      provSegTotal += 1;
      provSegCounts[v.choice] = (provSegCounts[v.choice] ?? 0) + 1;
    }
  }

  const isClosed = card.status === 'archived';
  const revealResults = Boolean(userVote || isClosed);
  const showPercentages = totalVotes >= MIN_PUBLIC_VOTES_FOR_PERCENTAGE;
  const isProvisionalResult = totalVotes < MIN_PUBLIC_VOTES_FOR_PERCENTAGE;
  const optionPercentages: Record<string, number> = {};
  if (showPercentages && totalVotes > 0) {
    for (const opt of card.options) {
      optionPercentages[opt.id] = Math.round(((optionCounts[opt.id] ?? 0) / totalVotes) * 100);
    }
  }

  const maxCount = Math.max(0, ...card.options.map((opt) => optionCounts[opt.id] ?? 0));
  const topOptionIds =
    totalVotes > 0 && maxCount > 0
      ? card.options.filter((opt) => (optionCounts[opt.id] ?? 0) === maxCount).map((opt) => opt.id)
      : [];
  const isTie = topOptionIds.length > 1;

  let segmentHighlight: string | null = null;
  if (userVote) {
    if (readerAge && readerAge !== 'Di bawah 18' && ageSegTotal >= MIN_SEGMENT_RESPONDENTS) {
      const topEntry = Object.entries(ageSegCounts).sort((a, b) => b[1] - a[1])[0];
      if (topEntry) {
        const pct = Math.round((topEntry[1] / ageSegTotal) * 100);
        const optLabel = card.options.find((o) => o.id === topEntry[0])?.label || topEntry[0];
        segmentHighlight = `Orang seusiamu (${readerAge}): ${pct}% memilih "${optLabel}"`;
      }
    } else if (readerProvince && provSegTotal >= MIN_SEGMENT_RESPONDENTS) {
      const topEntry = Object.entries(provSegCounts).sort((a, b) => b[1] - a[1])[0];
      if (topEntry) {
        const pct = Math.round((topEntry[1] / provSegTotal) * 100);
        const optLabel = card.options.find((o) => o.id === topEntry[0])?.label || topEntry[0];
        segmentHighlight = `Di ${readerProvince}: ${pct}% memilih "${optLabel}"`;
      }
    }
  }

  // Behavior follow-up ("Satu pertanyaan singkat lagi") is deferred in this release to protect feed momentum.
  const behaviorFollowUp: DebatePollCardRecord['pertanyaanPerilakuTerkait'] = null;
  const userBehaviorChoice: string | null = null;

  const votedAtMs = userVote ? Date.parse(userVote.timestamp) || null : null;
  const locked = isClosed
    ? true
    : userVote
      ? Boolean(userVote.undoUsed) || (votedAtMs !== null && Date.now() - votedAtMs > 10_000)
      : false;

  return {
    totalVotes,
    showPercentages,
    isProvisionalResult,
    underTenMessage: null,
    optionCounts: revealResults ? optionCounts : {},
    optionPercentages: revealResults ? optionPercentages : {},
    topOptionIds: revealResults ? topOptionIds : [],
    isTie: revealResults ? isTie : false,
    isClosed,
    userChoice: userVote?.choice ?? null,
    votedAt: votedAtMs,
    undoUsed: Boolean(userVote?.undoUsed),
    locked,
    segmentHighlight,
    behaviorFollowUp,
    userBehaviorChoice,
  };
}

function enforceMaxConsecutiveCategory(
  cards: DebatePollCardRecord[],
  maxConsecutive = 3
): DebatePollCardRecord[] {
  if (cards.length <= maxConsecutive) return cards;
  const remaining = [...cards];
  const result: DebatePollCardRecord[] = [];

  while (remaining.length > 0) {
    let pickIdx = 0;
    if (result.length >= maxConsecutive) {
      const tailCat = result[result.length - 1].category;
      let sameRun = 1;
      for (let i = result.length - 2; i >= 0 && result[i].category === tailCat; i -= 1) {
        sameRun += 1;
      }
      if (sameRun >= maxConsecutive) {
        const diffIdx = remaining.findIndex((c) => c.category !== tailCat);
        if (diffIdx >= 0) {
          pickIdx = diffIdx;
        }
      }
    }
    const [picked] = remaining.splice(pickIdx, 1);
    result.push(picked);
  }
  return result;
}

export async function composePublicDebateFeed(params: {
  mode?: 'untukmu' | 'populer' | 'category' | null;
  category?: string | null;
  search?: string | null;
  anonymousId?: string | null;
  userId?: string | null;
  excludeVoted?: boolean;
}): Promise<{
  cards: Array<PublicDebatePollCard & { voteSummary: PublicVoteSummary }>;
  categories: string[];
  activeMode: 'untukmu' | 'populer' | 'category';
  resolvedCategory: string | null;
  needsInterestOnboarding: boolean;
}> {
  await ensureDebateDbLoaded();
  await publishDueScheduledDebateCards();

  const published = memoryDb.cards
    .filter((c) => !c.isTest && c.status === 'published' && Boolean(c.coverImageUrl?.trim()))
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));

  const rawCategory = params.category && params.category !== 'Semua' ? params.category.trim() : '';
  const resolvedCategory = rawCategory
    ? slugToCategory(rawCategory, memoryDb.settings.categories) || rawCategory
    : null;

  const activeMode: 'untukmu' | 'populer' | 'category' =
    params.mode === 'populer'
      ? 'populer'
      : params.mode === 'category' || Boolean(resolvedCategory)
        ? 'category'
        : 'untukmu';

  const isSearchMode = Boolean(params.search && params.search.trim());
  const voteMap = getCardVoteCountMap();
  const [rate7dMap, rate48hMap] = await Promise.all([
    get7DayCardVoteRates(),
    get48HourCardVoteRates(),
  ]);

  // Identify cards already voted by this reader
  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;
  const votedCardIds = new Set<string>();
  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    if (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid)) {
      votedCardIds.add(v.cardId);
    }
  }

  const hotScore = (c: DebatePollCardRecord): number => {
    const r48 = rate48hMap.get(c.id);
    const r7 = rate7dMap.get(c.id);
    const totalV = voteMap.get(c.id) ?? 0;
    const rate48 = r48 ? r48.rate : 0;
    const rate7 = r7 ? r7.rate : 0;
    const overallRate = c.impressions > 0 ? Math.min(1, totalV / c.impressions) : 0;
    return (
      rate48 * 45 +
      (r48?.votes ?? 0) * 1.4 +
      rate7 * 25 +
      overallRate * 15 +
      Math.log10(totalV + 1) * 12
    );
  };

  const feedSourceByCardId = new Map<string, FeedSourceType>();
  let ordered: DebatePollCardRecord[] = [];
  let needsInterestOnboarding = false;

  if (isSearchMode) {
    const query = params.search!.trim();
    const scored = published
      .map((c) => ({ card: c, score: scoreCardSearchMatch(c, query) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (voteMap.get(b.card.id) ?? 0) - (voteMap.get(a.card.id) ?? 0));
    ordered = scored.map((x) => x.card);
    for (const c of ordered) {
      feedSourceByCardId.set(c.id, c.jenisKartu === 'INSIGHT' || c.isSponsored ? 'wajib' : 'minat');
    }
  } else if (activeMode === 'category' && resolvedCategory) {
    const targetSlug = categoryToSlug(resolvedCategory);
    const targetLower = resolvedCategory.toLowerCase();
    const matched = published.filter(
      (c) =>
        c.category.toLowerCase() === targetLower ||
        categoryToSlug(c.category) === targetSlug
    );
    // Unvoted first, then voted, sorted by hotScore/recency
    const unvoted = matched.filter((c) => !votedCardIds.has(c.id));
    const voted = matched.filter((c) => votedCardIds.has(c.id));
    ordered = [...unvoted, ...voted];
    for (const c of ordered) {
      feedSourceByCardId.set(c.id, c.jenisKartu === 'INSIGHT' || c.isSponsored ? 'wajib' : 'minat');
    }
  } else if (activeMode === 'populer') {
    const ranked = [...published].sort((a, b) => {
      const diff = hotScore(b) - hotScore(a);
      if (Math.abs(diff) > 0.05) return diff;
      const vDiff = (voteMap.get(b.id) ?? 0) - (voteMap.get(a.id) ?? 0);
      if (vDiff !== 0) return vDiff;
      return (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt);
    });
    ordered = enforceMaxConsecutiveCategory(ranked, 3);
    for (const c of ordered) {
      feedSourceByCardId.set(c.id, c.jenisKartu === 'INSIGHT' || c.isSponsored ? 'wajib' : 'ramai');
    }
  } else {
    // Personalized "Untukmu" feed:
    // ~60% minat, ~25% ramai (48h hot), ~15% eksplorasi, PLUS unbiased wajib (INSIGHT & sponsor) distributed evenly.
    const interestProfile = getReaderInterestProfile({
      anonymousId: params.anonymousId,
      userId: params.userId,
    });
    const combinedScores = new Map<string, number>();
    for (const cat of interestProfile.selectedTopics) {
      combinedScores.set(cat, (combinedScores.get(cat) || 0) + 8);
    }
    for (const [cat, score] of Object.entries(interestProfile.interestScores || {})) {
      combinedScores.set(cat, (combinedScores.get(cat) || 0) + Number(score || 0));
    }

    const hasPersonalInterests =
      interestProfile.selectedTopics.length > 0 ||
      interestProfile.learnedCategories.length > 0;
    needsInterestOnboarding = !hasPersonalInterests && !interestProfile.dismissedOnboarding;

    // Separate mandatory unbiased cards (INSIGHT + sponsored) from RINGAN pool
    const mandatoryCards = published.filter(
      (c) => c.jenisKartu === 'INSIGHT' || c.isSponsored
    );
    const ringanCards = published.filter(
      (c) => c.jenisKartu !== 'INSIGHT' && !c.isSponsored
    );

    const mandatoryUnvoted = mandatoryCards.filter((c) => !votedCardIds.has(c.id));
    const mandatoryVoted = mandatoryCards.filter((c) => votedCardIds.has(c.id));
    for (const c of mandatoryCards) feedSourceByCardId.set(c.id, 'wajib');

    const ringanUnvoted = ringanCards.filter((c) => !votedCardIds.has(c.id));
    const ringanVoted = ringanCards.filter((c) => votedCardIds.has(c.id));

    let composedRinganUnvoted: DebatePollCardRecord[] = [];

    if (!hasPersonalInterests) {
      // Cold-start fallback: rank like Populer (keep best 7d/48h RINGAN card at slot #1!)
      composedRinganUnvoted = [...ringanUnvoted].sort((a, b) => {
        const diff = hotScore(b) - hotScore(a);
        if (Math.abs(diff) > 0.05) return diff;
        return (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt);
      });
      for (const c of composedRinganUnvoted) {
        feedSourceByCardId.set(c.id, 'ramai');
      }
    } else {
      const scoreOfCat = (cat: string): number => combinedScores.get(cat) || 0;

      const minatCandidates = [...ringanUnvoted]
        .filter((c) => scoreOfCat(c.category) > -4)
        .sort((a, b) => {
          const sDiff = scoreOfCat(b.category) - scoreOfCat(a.category);
          if (Math.abs(sDiff) > 0.1) return sDiff;
          return hotScore(b) - hotScore(a);
        });

      const ramaiCandidates = [...ringanUnvoted]
        .filter((c) => scoreOfCat(c.category) > -6)
        .sort((a, b) => {
          const hDiff = hotScore(b) - hotScore(a);
          if (Math.abs(hDiff) > 0.05) return hDiff;
          return (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt);
        });

      const eksplorasiCandidates = [...ringanUnvoted]
        .filter((c) => scoreOfCat(c.category) > -6)
        .sort((a, b) => {
          // Prefer least-interacted / unseen categories (closest to 0 or lowest non-negative)
          const aScore = scoreOfCat(a.category);
          const bScore = scoreOfCat(b.category);
          const aUnseen = aScore === 0 ? 1 : 0;
          const bUnseen = bScore === 0 ? 1 : 0;
          if (bUnseen !== aUnseen) return bUnseen - aUnseen;
          if (aScore !== bScore) return aScore - bScore;
          return hotScore(b) - hotScore(a);
        });

      // 20-slot repeating ratio: 12 minat (60%), 5 ramai (25%), 3 eksplorasi (15%)
      const slotPattern: Array<'minat' | 'ramai' | 'eksplorasi'> = [
        'minat', 'minat', 'ramai', 'minat', 'eksplorasi',
        'minat', 'minat', 'ramai', 'minat', 'minat',
        'ramai', 'minat', 'eksplorasi', 'minat', 'minat',
        'ramai', 'minat', 'minat', 'ramai', 'eksplorasi',
      ];

      const pickedIds = new Set<string>();
      const pickFrom = (
        pool: DebatePollCardRecord[],
        source: 'minat' | 'ramai' | 'eksplorasi'
      ): boolean => {
        const next = pool.find((c) => !pickedIds.has(c.id));
        if (!next) return false;
        pickedIds.add(next.id);
        feedSourceByCardId.set(next.id, source);
        composedRinganUnvoted.push(next);
        return true;
      };

      let slotIdx = 0;
      const maxPasses = ringanUnvoted.length * 3 + 20;
      let guard = 0;
      while (pickedIds.size < ringanUnvoted.length && guard < maxPasses) {
        guard += 1;
        const desired = slotPattern[slotIdx % slotPattern.length];
        slotIdx += 1;
        let ok = false;
        if (desired === 'minat') ok = pickFrom(minatCandidates, 'minat');
        else if (desired === 'ramai') ok = pickFrom(ramaiCandidates, 'ramai');
        else ok = pickFrom(eksplorasiCandidates, 'eksplorasi');

        if (!ok) {
          // Fallback to any remaining unvoted ringan card
          const fallback = ringanUnvoted.find((c) => !pickedIds.has(c.id));
          if (!fallback) break;
          pickedIds.add(fallback.id);
          feedSourceByCardId.set(fallback.id, desired);
          composedRinganUnvoted.push(fallback);
        }
      }
    }

    // Evenly interleave unbiased mandatory (INSIGHT & sponsored) cards into unvoted feed
    // Keep slot #1 RINGAN when available so first fold stays light & snappy.
    const interleavedUnvoted: DebatePollCardRecord[] = [];
    const maxConsecInsight = memoryDb.settings.maxConsecutiveInsight || 2;
    let rIdx = 0;
    let mIdx = 0;
    let consecMandatory = 0;

    if (composedRinganUnvoted.length > 0) {
      interleavedUnvoted.push(composedRinganUnvoted[rIdx++]);
    }
    while (rIdx < composedRinganUnvoted.length || mIdx < mandatoryUnvoted.length) {
      const shouldInsertMandatory =
        mIdx < mandatoryUnvoted.length &&
        consecMandatory < maxConsecInsight &&
        (rIdx >= composedRinganUnvoted.length ||
          interleavedUnvoted.length % 3 === 2);

      if (shouldInsertMandatory) {
        interleavedUnvoted.push(mandatoryUnvoted[mIdx++]);
        consecMandatory += 1;
      } else if (rIdx < composedRinganUnvoted.length) {
        interleavedUnvoted.push(composedRinganUnvoted[rIdx++]);
        consecMandatory = 0;
      } else if (mIdx < mandatoryUnvoted.length) {
        interleavedUnvoted.push(mandatoryUnvoted[mIdx++]);
        consecMandatory += 1;
      }
    }

    // Sink already-voted cards to bottom in "Untukmu"
    const votedTail: DebatePollCardRecord[] = [...ringanVoted, ...mandatoryVoted];
    for (const c of ringanVoted) {
      if (!feedSourceByCardId.has(c.id)) {
        feedSourceByCardId.set(c.id, hasPersonalInterests ? 'minat' : 'ramai');
      }
    }

    ordered = [
      ...enforceMaxConsecutiveCategory(interleavedUnvoted, 3),
      ...enforceMaxConsecutiveCategory(votedTail, 3),
    ];
  }

  const filteredOrdered =
    params.excludeVoted && !isSearchMode
      ? ordered.filter((c) => !votedCardIds.has(c.id))
      : ordered;

  // Enforce minimum 5 cards between paired attitude-behavior cards
  const spacedOrdered = isSearchMode
    ? filteredOrdered
    : enforcePairedCardSpacing(filteredOrdered, 5);
  const commentCountMap = await getApprovedCommentCountMap();
  const publicCards = spacedOrdered.map((card) => {
    const totalVotes = voteMap.get(card.id) ?? 0;
    const commentCount = card.isSensitive ? 0 : (commentCountMap.get(card.id) ?? 0);
    const publicCard = toPublicDebatePollCard(card, totalVotes, commentCount);
    const voteSummary = buildPublicVoteSummaryForCard({
      card,
      anonymousId: params.anonymousId,
      userId: params.userId,
    });
    const feedSource =
      feedSourceByCardId.get(card.id) ||
      (card.jenisKartu === 'INSIGHT' || card.isSponsored ? 'wajib' : 'ramai');
    return {
      ...publicCard,
      feedSource,
      voteSummary,
    };
  });

  return {
    cards: publicCards,
    categories: memoryDb.settings.categories,
    activeMode,
    resolvedCategory,
    needsInterestOnboarding,
  };
}

export interface CompactSearchResultItem {
  id: string;
  slug: string;
  title: string;
  category: string;
  coverImageUrl: string | null;
  totalVotes: number;
  userVoted: boolean;
  publishedAt: string;
  score: number;
}

const DEFAULT_TRENDING_SEARCH_TERMS = [
  'kopi',
  'gaji',
  'kerja',
  'belanja',
  'martabak',
  'uang',
];

export async function searchPublicDebateCards(params: {
  query: string;
  anonymousId?: string | null;
  userId?: string | null;
}): Promise<{
  query: string;
  results: CompactSearchResultItem[];
  trendingTerms: string[];
}> {
  await ensureDebateDbLoaded();
  await publishDueScheduledDebateCards();

  const cleanQuery = String(params.query || '').trim().slice(0, 80);
  const published = memoryDb.cards.filter(
    (c) => !c.isTest && c.status === 'published' && Boolean(c.coverImageUrl?.trim())
  );
  const voteMap = getCardVoteCountMap();

  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;
  const votedCardIds = new Set<string>();
  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    if (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid)) {
      votedCardIds.add(v.cardId);
    }
  }

  let results: CompactSearchResultItem[] = [];
  if (cleanQuery.length >= 1) {
    results = published
      .map((card) => ({
        card,
        score: scoreCardSearchMatch(card, cleanQuery),
      }))
      .filter((x) => x.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          (voteMap.get(b.card.id) ?? 0) - (voteMap.get(a.card.id) ?? 0)
      )
      .slice(0, 25)
      .map(({ card, score }) => ({
        id: card.id,
        slug: card.slug,
        title: toSentenceCaseTitle(card.title),
        category: card.category,
        coverImageUrl: card.coverImageUrl || null,
        totalVotes: voteMap.get(card.id) ?? 0,
        userVoted: votedCardIds.has(card.id),
        publishedAt: card.publishedAt || card.createdAt,
        score,
      }));
  }

  const fromAnalytics = await getTrendingSearchKeywordsFromAnalytics(6);
  const trendingSet = new Set<string>(fromAnalytics);
  for (const fallback of DEFAULT_TRENDING_SEARCH_TERMS) {
    if (trendingSet.size >= 6) break;
    trendingSet.add(fallback);
  }

  return {
    query: cleanQuery,
    results,
    trendingTerms: Array.from(trendingSet).slice(0, 6),
  };
}

/**
 * Ensures paired attitude-behavior cards (`pairedCardId`) always have at least `minGapBetween`
 * cards between them (`Math.abs(i - j) >= minGapBetween + 1`).
 * If a category-filtered feed is too short to fit both with >= 5 cards in between, defers the
 * second card of the pair so attitude & behavior cards never appear back-to-back.
 */
function enforcePairedCardSpacing(
  cards: DebatePollCardRecord[],
  minGapBetween = 5
): DebatePollCardRecord[] {
  if (cards.length <= 1) return cards;
  const minDist = minGapBetween + 1;
  const result: DebatePollCardRecord[] = [];
  const remaining = [...cards];
  const placedIndexById = new Map<string, number>();

  const hasConflictAt = (card: DebatePollCardRecord, pos: number): boolean => {
    const partnerId = card.pairedCardId;
    if (partnerId) {
      const pIdx = placedIndexById.get(partnerId);
      if (pIdx !== undefined && Math.abs(pos - pIdx) < minDist) {
        return true;
      }
    }
    for (const [placedId, pIdx] of placedIndexById.entries()) {
      const placed = result[pIdx];
      if (placed?.pairedCardId === card.id && Math.abs(pos - pIdx) < minDist) {
        return true;
      }
    }
    return false;
  };

  while (remaining.length > 0) {
    const nextPos = result.length;
    const pickIdx = remaining.findIndex((c) => !hasConflictAt(c, nextPos));
    if (pickIdx >= 0) {
      const [picked] = remaining.splice(pickIdx, 1);
      placedIndexById.set(picked.id, result.length);
      result.push(picked);
    } else {
      // Try inserting remaining card into an earlier non-conflicting position (after Poll Hari Ini at index 0)
      const deferred = remaining.shift()!;
      let inserted = false;
      for (let pos = result.length; pos >= 1; pos -= 1) {
        const candidate = [...result.slice(0, pos), deferred, ...result.slice(pos)];
        const valid = candidate.every((c, idx) => {
          if (!c.pairedCardId) return true;
          const pIdx = candidate.findIndex((x) => x.id === c.pairedCardId);
          return pIdx === -1 || Math.abs(idx - pIdx) >= minDist;
        });
        if (valid) {
          result.splice(pos, 0, deferred);
          placedIndexById.clear();
          result.forEach((c, idx) => placedIndexById.set(c.id, idx));
          inserted = true;
          break;
        }
      }
      // If feed is genuinely too short (< 7 cards), omit the behavior twin so paired cards are never adjacent
      if (!inserted) {
        continue;
      }
    }
  }

  return result;
}

/**
 * Resolves a reader's current vote choice on a specific card (used to gate comment access
 * and lock team badges at comment creation time).
 */
export async function getReaderVoteChoiceForCard(params: {
  cardId: string;
  anonymousId?: string | null;
  userId?: string | null;
}): Promise<string | null> {
  await ensureDebateDbLoaded();
  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;

  for (const v of memoryDb.votes) {
    if (v.isSuspicious || v.cardId !== params.cardId) continue;
    if (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid)) {
      return v.choice;
    }
  }
  return null;
}

/**
 * Returns authoritative debate poll votes recorded in `memoryDb.votes` for a reader
 * across all linked anonymousIds and userId.
 */
export async function getDebateVotesForReader(
  anonymousId?: string | null,
  userId?: string | null
): Promise<{
  votedPolls: Record<string, string>;
  votedPollMeta: Record<string, { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }>;
  serverVoteCount: number;
}> {
  await ensureDebateDbLoaded();
  const profile = findReaderProfile(anonymousId, userId);
  const linkedAnons = new Set<string>();
  if (anonymousId) linkedAnons.add(anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = userId || profile?.userId || null;

  const votedPolls: Record<string, string> = {};
  const votedPollMeta: Record<
    string,
    { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }
  > = {};

  const testCardIds = new Set(memoryDb.cards.filter((c) => c.isTest).map((c) => c.id));
  for (const v of memoryDb.votes) {
    if (v.isSuspicious || testCardIds.has(v.cardId)) continue;
    if (!(linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid))) {
      continue;
    }
    const votedAtMs = Date.parse(v.timestamp) || Date.now();
    const locked = Boolean(v.undoUsed) || Date.now() - votedAtMs > 10_000;
    votedPolls[v.cardId] = v.choice;
    votedPollMeta[v.cardId] = {
      optionId: v.choice,
      votedAt: votedAtMs,
      undoUsed: Boolean(v.undoUsed),
      locked,
    };
  }

  return {
    votedPolls,
    votedPollMeta,
    serverVoteCount: Object.keys(votedPolls).length,
  };
}

/**
 * Migrates/re-syncs local votes (from legacy pre-deviceSecret identity) into the reader's
 * current verified server identity if they are not already present in `memoryDb.votes`.
 */
export async function syncLegacyLocalVotes(params: {
  anonymousId: string;
  userId?: string | null;
  localVotes: Record<string, string>;
  ip: string;
}): Promise<{
  votedPolls: Record<string, string>;
  votedPollMeta: Record<string, { optionId: string; votedAt: number; undoUsed: boolean; locked: boolean }>;
  serverVoteCount: number;
  migratedCount: number;
}> {
  await ensureDebateDbLoaded();
  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>([params.anonymousId]);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;

  const existingCardIds = new Set<string>();
  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    if (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid)) {
      existingCardIds.add(v.cardId);
    }
  }

  const cardById = new Map(memoryDb.cards.map((c) => [c.id, c]));
  const nowIso = new Date().toISOString();
  let migratedCount = 0;

  const entries = Object.entries(params.localVotes || {}).slice(0, 200);
  for (const [rawCardId, rawChoice] of entries) {
    const cardId = String(rawCardId || '').trim().slice(0, 80);
    const choice = String(rawChoice || '').trim().slice(0, 12);
    if (!cardId || !choice || existingCardIds.has(cardId)) continue;

    const card = cardById.get(cardId);
    if (!card) continue;
    const validOption = card.options.find((o) => o.id === choice);
    if (!validOption) continue;

    const voteRec: DebatePollVoteRecord = {
      voteId: `dv-mig-${crypto.randomUUID()}`,
      cardId: card.id,
      anonymousId: params.anonymousId,
      userId: effectiveUid,
      choice,
      displayedOptionOrder: card.options.map((o) => o.id),
      timeToVoteMs: null,
      isTooFast: false,
      isSuspicious: false,
      undoUsed: true,
      ageRange: profile?.ageRange ?? null,
      province: profile?.province ?? null,
      islandGroup: profile?.province ? getIslandGroupFromProvince(profile.province) : null,
      profession: profile?.profession ?? null,
      gender: profile?.gender ?? null,
      timestamp: nowIso,
    };

    memoryDb.votes.push(voteRec);
    existingCardIds.add(card.id);
    migratedCount += 1;
  }

  if (migratedCount > 0) {
    await persistImmediately();
  }

  const state = await getDebateVotesForReader(params.anonymousId, params.userId);
  return {
    ...state,
    migratedCount,
  };
}

/**
 * Returns aggregate voter lookup maps for admin comment engagement analytics
 * (strictly kept separate from insight datasets).
 */
export async function getVoterMetricsForCommentAnalytics(): Promise<{
  cards: DebatePollCardRecord[];
  uniqueVoterKeys: Set<string>;
  voterUserIdToKey: Map<string, string>;
  voterAnonIdToKey: Map<string, string>;
}> {
  await ensureDebateDbLoaded();
  const uniqueVoterKeys = new Set<string>();
  const voterUserIdToKey = new Map<string, string>();
  const voterAnonIdToKey = new Map<string, string>();

  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    const key = v.userId ? `uid:${v.userId}` : `anon:${v.anonymousId}`;
    uniqueVoterKeys.add(key);
    if (v.userId) voterUserIdToKey.set(v.userId, key);
    if (v.anonymousId) voterAnonIdToKey.set(v.anonymousId, key);
  }

  return {
    cards: memoryDb.cards,
    uniqueVoterKeys,
    voterUserIdToKey,
    voterAnonIdToKey,
  };
}

// ============================================================
// VOTING & DATA QUALITY (Bagian 4 & Bagian 8)
// ============================================================

function checkAndTrackIpRateLimit(ip: string): boolean {
  const now = Date.now();
  const list = (ipVoteTimestamps.get(ip) ?? []).filter((ts) => now - ts < IP_RATE_WINDOW_MS);
  list.push(now);
  ipVoteTimestamps.set(ip, list);
  return list.length > IP_RATE_LIMIT_MAX;
}

export async function submitDebatePollVote(params: {
  cardId: string;
  choice: string;
  anonymousId: string;
  userId?: string | null;
  displayedOptionOrder?: string[];
  timeToVoteMs?: number | null;
  isUndoChange?: boolean;
  voteMethod?: 'swipe' | 'tap' | null;
  feedSource?: FeedSourceType | null;
  fromRefPoll?: boolean;
  refPollSharer?: string | null;
  entryPath?: AnalyticsEntryPath | null;
  entrySource?: string | null;
  sessionId?: string | null;
  openedContextSlide?: boolean;
  isAdminOrTest?: boolean;
  ip: string;
}): Promise<{
  statusCode: number;
  ok: boolean;
  deduplicated?: boolean;
  error?: string;
  isSuspicious?: boolean;
  isTooFast?: boolean;
  voteSummary?: PublicVoteSummary;
  cardUnlocked?: KoleksiCardUnlockEvent | null;
  allUnlockedCards?: KoleksiCardUnlockEvent[];
  koleksiProgress?: {
    cardId: WargaCardId;
    categoryLabel: string;
    qualifyingCount: number;
    targetCount: number;
  } | null;
}> {
  await ensureDebateDbLoaded();
  const card = memoryDb.cards.find((c) => c.id === params.cardId);
  if (!card) {
    return { statusCode: 404, ok: false, error: 'Kartu polling tidak ditemukan.' };
  }
  if (card.status !== 'published') {
    return {
      statusCode: 409,
      ok: false,
      error: 'Polling ini sudah ditutup.',
      voteSummary: buildPublicVoteSummaryForCard({
        card,
        anonymousId: params.anonymousId,
        userId: params.userId,
      }),
    };
  }

  const validOption = card.options.find((o) => o.id === params.choice);
  if (!validOption) {
    return { statusCode: 400, ok: false, error: 'Pilihan opsi tidak valid.' };
  }

  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>([params.anonymousId]);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;

  const existing = memoryDb.votes.find(
    (v) =>
      !v.isSuspicious &&
      v.cardId === card.id &&
      (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid))
  );

  // Allow 1x undo within 10 seconds, or idempotent retry when submitting the exact same choice
  if (existing) {
    if (params.isUndoChange) {
      const elapsed = Date.now() - (Date.parse(existing.timestamp) || 0);
      if (existing.undoUsed || elapsed > 10_000) {
        return {
          statusCode: 409,
          ok: false,
          error: 'Pilihan sudah terkunci (batas ubah 10 detik berakhir).',
          voteSummary: buildPublicVoteSummaryForCard({
            card,
            anonymousId: params.anonymousId,
            userId: params.userId,
          }),
          cardUnlocked: null,
          allUnlockedCards: [],
        };
      }
      existing.choice = params.choice;
      existing.undoUsed = true;
      // Preserve original participantCountAtVote & eligibility; never duplicate card unlock on undo
      await persistImmediately();
      return {
        statusCode: 200,
        ok: true,
        voteSummary: buildPublicVoteSummaryForCard({
          card,
          anonymousId: params.anonymousId,
          userId: params.userId,
        }),
        cardUnlocked: null,
        allUnlockedCards: [],
      };
    }

    if (existing.choice === params.choice) {
      return {
        statusCode: 200,
        ok: true,
        deduplicated: true,
        voteSummary: buildPublicVoteSummaryForCard({
          card,
          anonymousId: params.anonymousId,
          userId: params.userId,
        }),
        cardUnlocked: null,
        allUnlockedCards: [],
      };
    }

    return {
      statusCode: 409,
      ok: false,
      error: 'Kamu sudah memberikan suara untuk kartu ini.',
      voteSummary: buildPublicVoteSummaryForCard({
        card,
        anonymousId: params.anonymousId,
        userId: params.userId,
      }),
      cardUnlocked: null,
      allUnlockedCards: [],
    };
  }

  const rateLimitExceeded = checkAndTrackIpRateLimit(params.ip);
  const timeMs =
    typeof params.timeToVoteMs === 'number' && Number.isFinite(params.timeToVoteMs)
      ? Math.max(0, Math.round(params.timeToVoteMs))
      : null;
  const isTooFast = timeMs !== null && timeMs < 1000;
  const isSuspicious = rateLimitExceeded;

  const displayedOrder =
    Array.isArray(params.displayedOptionOrder) && params.displayedOptionOrder.length > 0
      ? params.displayedOptionOrder.map((x) => String(x).slice(0, 8)).slice(0, 4)
      : card.options.map((o) => o.id);

  const validFeedSource: FeedSourceType | null =
    params.feedSource === 'minat' ||
    params.feedSource === 'ramai' ||
    params.feedSource === 'eksplorasi' ||
    params.feedSource === 'wajib'
      ? params.feedSource
      : card.jenisKartu === 'INSIGHT' || card.isSponsored
        ? 'wajib'
        : null;

  // Snapshot Koleksi V2 card tiers BEFORE this vote so we accurately detect newly unlocked / upgraded cards
  const tiersBefore = new Map<WargaCardId, WargaCardTier>();
  if (!isSuspicious && !card.isSponsored && !card.isTest) {
    const beforeState = computeKoleksiSnapshotSync({
      linkedAnons,
      effectiveUid,
    });
    for (const item of beforeState.cards) {
      tiersBefore.set(item.id, item.tier);
    }
  }

  const validParticipantsBefore = memoryDb.votes.filter(
    (v) => !v.isSuspicious && v.cardId === card.id
  ).length;
  const participantCountAtVote = validParticipantsBefore + (isSuspicious ? 0 : 1);

  const openedContextSlide = Boolean(params.openedContextSlide);
  const qualifiesForKoleksi =
    !isSuspicious &&
    !card.isSponsored &&
    !card.isTest &&
    (openedContextSlide || (timeMs !== null && timeMs >= QUALIFYING_MIN_DWELL_MS));

  const isTestOrAdminVote = Boolean(params.isAdminOrTest || card.isTest);
  const voteRecord: DebatePollVoteRecord = {
    voteId: `dv-${crypto.randomUUID()}`,
    cardId: card.id,
    anonymousId: params.anonymousId,
    userId: effectiveUid,
    choice: params.choice,
    displayedOptionOrder: displayedOrder,
    timeToVoteMs: timeMs,
    isTooFast,
    isSuspicious,
    undoUsed: false,
    ...(params.fromRefPoll ? { fromRefPoll: true } : {}),
    ...(params.refPollSharer ? { refPollSharer: String(params.refPollSharer).slice(0, 120) } : {}),
    ...(validFeedSource ? { feedSource: validFeedSource } : {}),
    ...(isTestOrAdminVote ? { isAdminOrTest: true } : {}),
    ageRange: profile?.ageRange ?? null,
    province: profile?.province ?? null,
    islandGroup: profile?.province ? getIslandGroupFromProvince(profile.province) : null,
    profession: profile?.profession ?? null,
    gender: profile?.gender ?? null,
    participantCountAtVote,
    participantCountBackfilled: false,
    openedContextSlide,
    qualifiesForKoleksi,
    koleksiEligibilityBackfilled: false,
    timestamp: new Date().toISOString(),
  };

  memoryDb.votes.push(voteRecord);
  // Durable write before returning 200 OK so server restarts never drop accepted votes
  await persistImmediately();

  const allUnlockedCards: KoleksiCardUnlockEvent[] = [];
  let koleksiProgress: {
    cardId: WargaCardId;
    categoryLabel: string;
    qualifyingCount: number;
    targetCount: number;
  } | null = null;

  if (!isSuspicious) {
    // Update user interest profile (+3 for vote) for non-test cards
    if (!card.isTest) {
      updateReaderInterestSignal({
        anonymousId: params.anonymousId,
        userId: effectiveUid,
        category: card.category,
        signal: 'vote',
        cardId: card.id,
      });
    }

    const actorKey = effectiveUid ? `uid:${effectiveUid}` : `anon:${params.anonymousId}`;
    const validMethod =
      card.options.length === 2 && (params.voteMethod === 'swipe' || params.voteMethod === 'tap')
        ? params.voteMethod
        : undefined;
    const resolvedEntryPath: AnalyticsEntryPath =
      params.entryPath === 'share_link' || params.fromRefPoll ? 'share_link' : 'beranda';
    const pickedFirstOption =
      card.options.length === 2 && displayedOrder.length > 0
        ? params.choice === displayedOrder[0]
        : undefined;
    const eventMeta: Record<string, string | number | boolean> = {
      ...(validMethod ? { vote_method: validMethod } : {}),
      ...(validFeedSource ? { feedSource: validFeedSource } : {}),
      category: card.category,
      option_count: card.options.length,
      ...(timeMs !== null ? { time_to_vote_ms: timeMs } : {}),
      ...(pickedFirstOption !== undefined ? { picked_first_option: pickedFirstOption } : {}),
      qualifies_for_koleksi: qualifiesForKoleksi,
    };

    void recordDebateAnalyticsEvent({
      event: 'vote_cast',
      actorKey,
      cardId: card.id,
      meta: eventMeta,
      entryPath: resolvedEntryPath,
      entrySource: params.entrySource ?? null,
      sessionId: params.sessionId ?? null,
      isAdminOrTest: isTestOrAdminVote,
      fromRefPoll: Boolean(params.fromRefPoll),
      timestamp: voteRecord.timestamp,
    }).catch(() => {});

    void recordDebateAnalyticsEvent({
      event: 'vote_saved',
      actorKey,
      cardId: card.id,
      meta: eventMeta,
      entryPath: resolvedEntryPath,
      entrySource: params.entrySource ?? null,
      sessionId: params.sessionId ?? null,
      isAdminOrTest: isTestOrAdminVote,
      fromRefPoll: Boolean(params.fromRefPoll),
      timestamp: voteRecord.timestamp,
    }).catch(() => {});

    // Koleksi V2 ("Warga Kurioz"): Valo unlocks on the 1st saved non-sponsored, non-test vote;
    // category cards require qualifying votes (openedContextSlide or dwell >= 8s). ZERO points awarded.
    if (!card.isSponsored && !card.isTest) {
      const afterState = computeKoleksiSnapshotSync({
        linkedAnons,
        effectiveUid,
      });

      if (qualifiesForKoleksi) {
        const catCardDef = getWargaCardForCategory(card.category);
        if (catCardDef) {
          const afterCatItem = afterState.cards.find((c) => c.id === catCardDef.id);
          if (afterCatItem) {
            const targetCount =
              afterCatItem.tier === 'locked' ? REGULAR_CARD_THRESHOLD : GOLD_CARD_THRESHOLD;
            koleksiProgress = {
              cardId: catCardDef.id,
              categoryLabel: catCardDef.categoryLabel,
              qualifyingCount: afterCatItem.qualifyingCount,
              targetCount,
            };
            void recordDebateAnalyticsEvent({
              event: 'card_progress',
              actorKey,
              cardId: card.id,
              meta: {
                wargaCardId: catCardDef.id,
                category: catCardDef.categoryLabel,
                qualifyingCount: afterCatItem.qualifyingCount,
                targetCount,
                tier: afterCatItem.tier,
              },
              entryPath: resolvedEntryPath,
              entrySource: params.entrySource ?? null,
              sessionId: params.sessionId ?? null,
              isAdminOrTest: isTestOrAdminVote,
              fromRefPoll: Boolean(params.fromRefPoll),
              timestamp: voteRecord.timestamp,
            }).catch(() => {});
          }
        }
      }

      // Detect newly unlocked cards or upgrades to Gold (priority: Gold > category card > Si Peta > Valo)
      for (const afterCard of afterState.cards) {
        const prevTier = tiersBefore.get(afterCard.id) ?? 'locked';
        if (afterCard.tier !== prevTier && (afterCard.tier === 'regular' || afterCard.tier === 'gold')) {
          const upgradedToGold = prevTier === 'regular' && afterCard.tier === 'gold';
          allUnlockedCards.push({
            cardId: afterCard.id,
            name: afterCard.name,
            categoryLabel: afterCard.categoryLabel,
            kind: afterCard.kind,
            tier: afterCard.tier,
            upgradedToGold,
            bgColor: afterCard.bgColor,
            goldBgColor: afterCard.goldBgColor,
            assetUrl: afterCard.assetUrl,
          });

          void recordDebateAnalyticsEvent({
            event: 'card_unlocked',
            actorKey,
            cardId: card.id,
            meta: {
              cardId: afterCard.id,
              cardName: afterCard.name,
              category: afterCard.categoryLabel,
              tier: afterCard.tier,
              upgradedToGold,
            },
            entryPath: resolvedEntryPath,
            entrySource: params.entrySource ?? null,
            sessionId: params.sessionId ?? null,
            isAdminOrTest: isTestOrAdminVote,
            fromRefPoll: Boolean(params.fromRefPoll),
            timestamp: voteRecord.timestamp,
          }).catch(() => {});
        }
      }

      // Prioritize display order when 2 cards unlock together (e.g., 5th category card + Si Peta)
      allUnlockedCards.sort((a, b) => {
        const score = (x: KoleksiCardUnlockEvent) =>
          x.upgradedToGold ? 4 : x.kind === 'category' ? 3 : x.cardId === 'si-peta' ? 2 : 1;
        return score(b) - score(a);
      });
    }
  }

  return {
    statusCode: isSuspicious ? 429 : 200,
    ok: !isSuspicious,
    error: isSuspicious ? 'Terlalu banyak suara dalam waktu singkat. Coba lagi sebentar.' : undefined,
    isSuspicious,
    isTooFast,
    voteSummary: buildPublicVoteSummaryForCard({
      card,
      anonymousId: params.anonymousId,
      userId: params.userId,
    }),
    cardUnlocked: allUnlockedCards[0] ?? null,
    allUnlockedCards,
    koleksiProgress,
  };
}

export async function submitBehaviorFollowUpVote(params: {
  cardId: string;
  behaviorChoice: string;
  anonymousId: string;
  userId?: string | null;
}): Promise<{ ok: boolean; error?: string; voteSummary?: PublicVoteSummary }> {
  await ensureDebateDbLoaded();
  const card = memoryDb.cards.find((c) => c.id === params.cardId && c.status === 'published');
  if (!card || !card.pertanyaanPerilakuTerkait) {
    return { ok: false, error: 'Pertanyaan lanjutan tidak ditemukan.' };
  }

  const validOpt = card.pertanyaanPerilakuTerkait.options.find(
    (o) => o.id === params.behaviorChoice
  );
  if (!validOpt) {
    return { ok: false, error: 'Pilihan perilaku tidak valid.' };
  }

  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>([params.anonymousId]);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;

  const attitudeVote = memoryDb.votes.find(
    (v) =>
      !v.isSuspicious &&
      v.cardId === card.id &&
      (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid))
  );
  if (!attitudeVote) {
    return { ok: false, error: 'Pilih jawaban polling utama terlebih dahulu.' };
  }

  const existing = memoryDb.behaviorVotes.find(
    (bv) =>
      bv.cardId === card.id &&
      (linkedAnons.has(bv.anonymousId) || (effectiveUid && bv.userId === effectiveUid))
  );
  if (existing) {
    return {
      ok: true,
      voteSummary: buildPublicVoteSummaryForCard({
        card,
        anonymousId: params.anonymousId,
        userId: params.userId,
      }),
    };
  }

  memoryDb.behaviorVotes.push({
    id: `bv-${crypto.randomUUID()}`,
    cardId: card.id,
    anonymousId: params.anonymousId,
    userId: effectiveUid,
    attitudeChoice: attitudeVote.choice,
    behaviorChoice: params.behaviorChoice,
    timestamp: new Date().toISOString(),
  });
  schedulePersist();

  return {
    ok: true,
    voteSummary: buildPublicVoteSummaryForCard({
      card,
      anonymousId: params.anonymousId,
      userId: params.userId,
    }),
  };
}

export async function recordDebateCardEvent(
  cardId: string,
  event: 'impression' | 'share' | 'save' | 'unsave',
  actorContext?: {
    anonymousId?: string | null;
    userId?: string | null;
    feedSource?: FeedSourceType | null;
  }
): Promise<void> {
  await ensureDebateDbLoaded();
  const card = memoryDb.cards.find((c) => c.id === cardId);
  if (!card) return;
  if (event === 'impression') card.impressions += 1;
  else if (event === 'share') card.sharesCount += 1;
  else if (event === 'save') card.savesCount += 1;
  else if (event === 'unsave') card.savesCount = Math.max(0, card.savesCount - 1);
  schedulePersist();

  if (actorContext && (actorContext.anonymousId || actorContext.userId)) {
    if (event === 'save') {
      updateReaderInterestSignal({
        anonymousId: actorContext.anonymousId,
        userId: actorContext.userId,
        category: card.category,
        signal: 'save',
        cardId: card.id,
      });
    } else if (event === 'share') {
      updateReaderInterestSignal({
        anonymousId: actorContext.anonymousId,
        userId: actorContext.userId,
        category: card.category,
        signal: 'share',
        cardId: card.id,
      });
    }
  }
}

export function deleteDebateVotesForReader(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): number {
  const before = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (params.userId && v.userId === params.userId) return false;
    if (params.anonymousId && v.anonymousId === params.anonymousId) return false;
    return true;
  });
  memoryDb.behaviorVotes = memoryDb.behaviorVotes.filter((bv) => {
    if (params.userId && bv.userId === params.userId) return false;
    if (params.anonymousId && bv.anonymousId === params.anonymousId) return false;
    return true;
  });
  const removed = before - memoryDb.votes.length;
  if (removed > 0) schedulePersist();
  return removed;
}

// ============================================================
// BAGIAN 6 & 7 — HALAMAN INSIGHT & MONETISASI (Brand Reports + Klien Scoping)
// ============================================================

export interface SegmentRow {
  segment: string;
  n: number;
  insufficient: boolean;
  percentages: Record<string, number>;
  counts: Record<string, number>;
}

export interface AttitudeBehaviorCrossTab {
  question: string;
  totalPaired: number;
  insufficient: boolean;
  gapUcapanPerilakuPct: number | null;
  matrix: Array<{
    attitudeOptionId: string;
    attitudeLabel: string;
    total: number;
    behaviors: Array<{
      behaviorOptionId: string;
      behaviorLabel: string;
      count: number;
      pct: number;
    }>;
  }>;
}

export interface CardInsightReport {
  cardId: string;
  title: string;
  category: string;
  question: string;
  options: Array<{ id: string; label: string }>;
  jenisKartu: 'RINGAN' | 'INSIGHT';
  kategoriIndustri: string;
  tujuanInsight: string;
  isSponsored: boolean;
  sponsorName: string | null;
  impressions: number;
  sharesCount: number;
  totalValidVotes: number;
  excludedTooFastCount: number;
  excludedSuspiciousCount: number;
  excludedMinorCount: number;
  excludedAdminOrTestCount: number;
  excludedRefPollCount: number;
  voteRatePct: number;
  shareRatePct: number;
  periodStart: string | null;
  periodEnd: string | null;
  overallPercentages: Record<string, number>;
  overallCounts: Record<string, number>;
  segments: {
    usia: SegmentRow[];
    jenisKelamin: SegmentRow[];
    pulau: SegmentRow[];
    provinsi: SegmentRow[];
    kesibukan: SegmentRow[];
    usiaXGender: SegmentRow[];
  };
  ucapanVsPerilaku: AttitudeBehaviorCrossTab | null;
}

export interface AdminMembershipAnalytics {
  totalProfiles: number;
  panelKuriozOptInCount: number;
  avgPointsPerActiveUserPerDay: number;
  totalPointsEarned30d: number;
  totalTransactions30d: number;
  abuseBlockedCount: number;
  levelDistribution: Array<{
    levelId: MembershipLevelId;
    levelName: string;
    count: number;
    pct: number;
  }>;
  d7RetentionByLevel: D7RetentionByLevelRow[];
}

export interface DebateInsightsPayload {
  generatedAt: string;
  methodologyNote: string;
  minSegmentThreshold: number;
  filters: {
    industry: string | null;
    jenis: string | null;
    fromDate: string | null;
    toDate: string | null;
    excludeTooFast: boolean;
    excludeAdminOrTest: boolean;
    excludeRefPoll: boolean;
    allowedIndustries: string[] | null;
  };
  summary: {
    totalCards: number;
    totalValidVotes: number;
    totalSponsoredCards: number;
    totalExcludedSuspicious: number;
    totalExcludedTooFast: number;
    totalExcludedMinor: number;
    totalExcludedAdminOrTest: number;
    totalExcludedRefPoll: number;
  };
  analytics60d: DebateAnalyticsSummary60d;
  dataHealth: ReturnType<typeof getReaderDataHealthSummary>;
  /** Admin-only membership analytics — NEVER exposed to Klien role or brand CSV exports */
  membershipAnalytics?: AdminMembershipAnalytics;
  cards: CardInsightReport[];
}

function buildSegmentRows(
  buckets: Map<string, { n: number; counts: Record<string, number> }>,
  optionIds: string[]
): SegmentRow[] {
  return Array.from(buckets.entries())
    .map(([segment, data]) => {
      const insufficient = data.n < MIN_SEGMENT_RESPONDENTS;
      const percentages: Record<string, number> = {};
      if (!insufficient && data.n > 0) {
        for (const oid of optionIds) {
          percentages[oid] = Math.round(((data.counts[oid] ?? 0) / data.n) * 100);
        }
      }
      return {
        segment,
        n: data.n,
        insufficient,
        percentages,
        counts: insufficient ? {} : data.counts,
      };
    })
    .sort((a, b) => b.n - a.n);
}

export async function computeDebateInsights(params: {
  industry?: string | null;
  jenis?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  excludeTooFast?: boolean;
  excludeAdminOrTest?: boolean;
  excludeRefPoll?: boolean;
  allowedIndustries?: string[] | null;
  sponsoredOnly?: boolean;
  includeMembershipAnalytics?: boolean;
}): Promise<DebateInsightsPayload> {
  await ensureDebateDbLoaded();

  const excludeTooFast = params.excludeTooFast !== false;
  const excludeAdminOrTest = params.excludeAdminOrTest !== false;
  const excludeRefPoll = Boolean(params.excludeRefPoll);
  const fromMs =
    params.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(params.fromDate)
      ? Date.parse(`${params.fromDate}T00:00:00.000Z`)
      : null;
  const toMs =
    params.toDate && /^\d{4}-\d{2}-\d{2}$/.test(params.toDate)
      ? Date.parse(`${params.toDate}T23:59:59.999Z`)
      : null;

  let cards = memoryDb.cards.filter((c) => !c.isTest && c.status !== 'draft');

  // Strict server-side Klien scoping
  if (Array.isArray(params.allowedIndustries)) {
    const allowedSet = new Set(params.allowedIndustries.map((x) => x.toLowerCase()));
    cards = cards.filter((c) => allowedSet.has(c.kategoriIndustri.toLowerCase()));
  }

  if (params.industry && params.industry !== 'Semua') {
    const ind = params.industry.toLowerCase();
    cards = cards.filter((c) => c.kategoriIndustri.toLowerCase() === ind);
  }
  if (params.jenis === 'RINGAN' || params.jenis === 'INSIGHT') {
    cards = cards.filter((c) => c.jenisKartu === params.jenis);
  }
  if (params.sponsoredOnly) {
    cards = cards.filter((c) => c.isSponsored);
  }

  let totalValidVotes = 0;
  let totalExcludedSuspicious = 0;
  let totalExcludedTooFast = 0;
  let totalExcludedMinor = 0;
  let totalExcludedAdminOrTest = 0;
  let totalExcludedRefPoll = 0;
  const validVoterActorKeys = new Set<string>();
  const cardImpressionsFallback: Record<string, number> = {};
  const cardVotesFallback: Record<string, number> = {};
  const cardSharesFallback: Record<string, number> = {};

  const cardReports: CardInsightReport[] = [];

  for (const card of cards) {
    const optionIds = card.options.map((o) => o.id);
    const overallCounts: Record<string, number> = {};
    for (const oid of optionIds) overallCounts[oid] = 0;

    const usiaMap = new Map<string, { n: number; counts: Record<string, number> }>();
    const genderMap = new Map<string, { n: number; counts: Record<string, number> }>();
    const pulauMap = new Map<string, { n: number; counts: Record<string, number> }>();
    const provMap = new Map<string, { n: number; counts: Record<string, number> }>();
    const profMap = new Map<string, { n: number; counts: Record<string, number> }>();
    const usiaGenderMap = new Map<string, { n: number; counts: Record<string, number> }>();

    let cardValid = 0;
    let cardSuspicious = 0;
    let cardTooFast = 0;
    let cardMinor = 0;
    let cardAdminOrTest = 0;
    let cardRefPoll = 0;
    let minTs: number | null = null;
    let maxTs: number | null = null;

    const addBucket = (
      map: Map<string, { n: number; counts: Record<string, number> }>,
      key: string | null | undefined,
      choice: string
    ) => {
      if (!key) return;
      const cur = map.get(key) ?? { n: 0, counts: {} };
      cur.n += 1;
      cur.counts[choice] = (cur.counts[choice] ?? 0) + 1;
      map.set(key, cur);
    };

    for (const v of memoryDb.votes) {
      if (v.cardId !== card.id) continue;
      const ts = Date.parse(v.timestamp);
      if (fromMs !== null && Number.isFinite(ts) && ts < fromMs) continue;
      if (toMs !== null && Number.isFinite(ts) && ts > toMs) continue;

      if (v.isSuspicious) {
        cardSuspicious += 1;
        continue;
      }
      if (excludeAdminOrTest && v.isAdminOrTest) {
        cardAdminOrTest += 1;
        continue;
      }
      if (excludeRefPoll && v.fromRefPoll) {
        cardRefPoll += 1;
        continue;
      }
      if (excludeTooFast && v.isTooFast) {
        cardTooFast += 1;
        continue;
      }

      // Live lookup latest profile for up-to-date demographics & under-18 check
      const liveProfile = findReaderProfile(v.anonymousId, v.userId);
      const age = liveProfile?.ageRange ?? v.ageRange ?? null;
      if (age === 'Di bawah 18') {
        cardMinor += 1;
        continue;
      }

      const province = liveProfile?.province ?? v.province ?? null;
      const island =
        liveProfile?.islandGroup ??
        v.islandGroup ??
        (province ? getIslandGroupFromProvince(province) : null);
      const profession = liveProfile?.profession ?? v.profession ?? null;
      const gender = liveProfile?.gender ?? v.gender ?? null;

      cardValid += 1;
      validVoterActorKeys.add(v.userId ? `uid:${v.userId}` : `anon:${v.anonymousId}`);
      overallCounts[v.choice] = (overallCounts[v.choice] ?? 0) + 1;
      if (Number.isFinite(ts)) {
        if (minTs === null || ts < minTs) minTs = ts;
        if (maxTs === null || ts > maxTs) maxTs = ts;
      }

      addBucket(usiaMap, age, v.choice);
      addBucket(genderMap, gender, v.choice);
      addBucket(pulauMap, island, v.choice);
      addBucket(provMap, province, v.choice);
      addBucket(profMap, profession, v.choice);
      if (age && gender) {
        addBucket(usiaGenderMap, `${age} · ${gender}`, v.choice);
      }
    }

    totalValidVotes += cardValid;
    totalExcludedSuspicious += cardSuspicious;
    totalExcludedTooFast += cardTooFast;
    totalExcludedMinor += cardMinor;
    totalExcludedAdminOrTest += cardAdminOrTest;
    totalExcludedRefPoll += cardRefPoll;
    cardImpressionsFallback[card.id] = card.impressions;
    cardVotesFallback[card.id] = cardValid;
    cardSharesFallback[card.id] = card.sharesCount;

    const overallPercentages: Record<string, number> = {};
    for (const oid of optionIds) {
      overallPercentages[oid] =
        cardValid > 0 ? Math.round(((overallCounts[oid] ?? 0) / cardValid) * 100) : 0;
    }

    // Bagian 4: Ucapan vs Perilaku cross-tab
    let ucapanVsPerilaku: AttitudeBehaviorCrossTab | null = null;
    if (card.pertanyaanPerilakuTerkait) {
      const bOpts = card.pertanyaanPerilakuTerkait.options;
      const paired = memoryDb.behaviorVotes.filter((bv) => {
        if (bv.cardId !== card.id) return false;
        const ts = Date.parse(bv.timestamp);
        if (fromMs !== null && Number.isFinite(ts) && ts < fromMs) return false;
        if (toMs !== null && Number.isFinite(ts) && ts > toMs) return false;
        const lp = findReaderProfile(bv.anonymousId, bv.userId);
        if (lp?.ageRange === 'Di bawah 18') return false;
        return true;
      });

      const insufficient = paired.length < MIN_SEGMENT_RESPONDENTS;
      const matrix = card.options.map((attOpt) => {
        const sub = paired.filter((p) => p.attitudeChoice === attOpt.id);
        return {
          attitudeOptionId: attOpt.id,
          attitudeLabel: attOpt.label,
          total: sub.length,
          behaviors: bOpts.map((bOpt) => {
            const cnt = sub.filter((p) => p.behaviorChoice === bOpt.id).length;
            return {
              behaviorOptionId: bOpt.id,
              behaviorLabel: bOpt.label,
              count: insufficient ? 0 : cnt,
              pct: !insufficient && sub.length > 0 ? Math.round((cnt / sub.length) * 100) : 0,
            };
          }),
        };
      });

      // Gap ucapan-perilaku: % of respondents choosing option A (ideal attitude) who did NOT choose behavior option A
      let gapUcapanPerilakuPct: number | null = null;
      if (!insufficient && matrix[0] && matrix[0].total > 0 && matrix[0].behaviors[0]) {
        gapUcapanPerilakuPct = Math.max(0, 100 - matrix[0].behaviors[0].pct);
      }

      ucapanVsPerilaku = {
        question: card.pertanyaanPerilakuTerkait.question,
        totalPaired: paired.length,
        insufficient,
        gapUcapanPerilakuPct,
        matrix,
      };
    }

    cardReports.push({
      cardId: card.id,
      title: card.title,
      category: card.category,
      question: card.question,
      options: card.options,
      jenisKartu: card.jenisKartu,
      kategoriIndustri: card.kategoriIndustri,
      tujuanInsight: card.tujuanInsight,
      isSponsored: card.isSponsored,
      sponsorName: card.sponsorName,
      impressions: card.impressions,
      sharesCount: card.sharesCount,
      totalValidVotes: cardValid,
      excludedTooFastCount: cardTooFast,
      excludedSuspiciousCount: cardSuspicious,
      excludedMinorCount: cardMinor,
      excludedAdminOrTestCount: cardAdminOrTest,
      excludedRefPollCount: cardRefPoll,
      voteRatePct:
        card.impressions > 0 ? Number(((cardValid / card.impressions) * 100).toFixed(1)) : 0,
      shareRatePct:
        cardValid > 0
          ? Number(((card.sharesCount / cardValid) * 100).toFixed(1))
          : card.impressions > 0
            ? Number(((card.sharesCount / card.impressions) * 100).toFixed(1))
            : 0,
      periodStart: minTs ? new Date(minTs).toISOString().slice(0, 10) : card.publishedAt?.slice(0, 10) ?? null,
      periodEnd: maxTs ? new Date(maxTs).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      overallPercentages,
      overallCounts,
      segments: {
        usia: buildSegmentRows(usiaMap, optionIds),
        jenisKelamin: buildSegmentRows(genderMap, optionIds),
        pulau: buildSegmentRows(pulauMap, optionIds),
        provinsi: buildSegmentRows(provMap, optionIds),
        kesibukan: buildSegmentRows(profMap, optionIds),
        usiaXGender: buildSegmentRows(usiaGenderMap, optionIds),
      },
      ucapanVsPerilaku,
    });
  }

  const excludedTestCardIds = new Set(memoryDb.cards.filter((c) => c.isTest).map((c) => c.id));
  const [analytics60d, suggestionWeeklyStats] = await Promise.all([
    computeDebateAnalyticsSummary60d({
      excludeAdminOrTest,
      excludeRefPoll,
      excludedCardIds: excludedTestCardIds,
      cardImpressionsFallback,
      cardVotesFallback,
      cardSharesFallback,
      voterActorKeys: validVoterActorKeys,
    }),
    getSuggestionWeeklyMetrics(),
  ]);
  analytics60d.suggestionWeeklyStats = suggestionWeeklyStats;

  let membershipAnalytics: AdminMembershipAnalytics | undefined;
  if (params.includeMembershipAnalytics && !Array.isArray(params.allowedIndustries)) {
    const dist = getReaderMembershipDistributionAndResolver();
    const [txMetrics, d7RetentionByLevel] = await Promise.all([
      computeMembershipTransactionMetrics(),
      computeD7RetentionByLevel(dist.resolveActorLevel, excludeAdminOrTest),
    ]);
    membershipAnalytics = {
      totalProfiles: dist.totalProfiles,
      panelKuriozOptInCount: dist.panelKuriozOptInCount,
      avgPointsPerActiveUserPerDay: txMetrics.avgPointsPerActiveUserPerDay,
      totalPointsEarned30d: txMetrics.totalPointsEarned30d,
      totalTransactions30d: txMetrics.totalTransactions30d,
      abuseBlockedCount: txMetrics.abuseBlockedCount,
      levelDistribution: dist.levelDistribution,
      d7RetentionByLevel,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    methodologyNote: INSIGHT_METHODOLOGY_NOTE,
    minSegmentThreshold: MIN_SEGMENT_RESPONDENTS,
    filters: {
      industry: params.industry || null,
      jenis: params.jenis || null,
      fromDate: params.fromDate || null,
      toDate: params.toDate || null,
      excludeTooFast,
      excludeAdminOrTest,
      excludeRefPoll,
      allowedIndustries: params.allowedIndustries ?? null,
    },
    summary: {
      totalCards: cardReports.length,
      totalValidVotes,
      totalSponsoredCards: cardReports.filter((c) => c.isSponsored).length,
      totalExcludedSuspicious,
      totalExcludedTooFast,
      totalExcludedMinor,
      totalExcludedAdminOrTest,
      totalExcludedRefPoll,
    },
    analytics60d,
    dataHealth: getReaderDataHealthSummary(),
    ...(membershipAnalytics ? { membershipAnalytics } : {}),
    cards: cardReports,
  };
}

/**
 * Bagian 6: Export strictly AGGREGATE CSV (ZERO user IDs, ZERO per-person data).
 * Includes mandatory n, collection period, and methodology note.
 */
export function buildAggregateInsightsCsv(payload: DebateInsightsPayload): string {
  const metaLines = [
    `# Laporan Agregat Insight Kurioz`,
    `# Tanggal Export: ${payload.generatedAt}`,
    `# Catatan Metodologi: ${payload.methodologyNote}`,
    `# Ambang Batas Segmen Minimum: n >= ${payload.minSegmentThreshold} (di bawah ${payload.minSegmentThreshold} ditandai "Data belum cukup")`,
    '',
  ];

  const header = [
    'card_id',
    'judul_topik',
    'kategori',
    'kategori_industri',
    'jenis_kartu',
    'sponsor',
    'periode_mulai',
    'periode_selesai',
    'dimensi_segmen',
    'nilai_segmen',
    'n_responden',
    'status_segmen',
    'ringkasan_hasil_persen',
    'gap_ucapan_perilaku_pct',
  ].join(',');

  const rows: string[] = [];

  for (const card of payload.cards) {
    const formatPctSummary = (pcts: Record<string, number>, insufficient: boolean) => {
      if (insufficient) return 'Data belum cukup';
      return card.options
        .map((o) => `${o.id} (${o.label}): ${pcts[o.id] ?? 0}%`)
        .join(' | ');
    };

    const baseCols = [
      escapeCsvCell(card.cardId),
      escapeCsvCell(card.title),
      escapeCsvCell(card.category),
      escapeCsvCell(card.kategoriIndustri),
      escapeCsvCell(card.jenisKartu),
      escapeCsvCell(card.isSponsored ? card.sponsorName || 'Sponsored' : ''),
      escapeCsvCell(card.periodStart || ''),
      escapeCsvCell(card.periodEnd || ''),
    ];

    // Overall row
    rows.push(
      [
        ...baseCols,
        escapeCsvCell('Total'),
        escapeCsvCell('Semua Responden (>=18)'),
        escapeCsvCell(card.totalValidVotes),
        escapeCsvCell(card.totalValidVotes >= MIN_PUBLIC_VOTES_FOR_PERCENTAGE ? 'Cukup' : 'Belum cukup'),
        escapeCsvCell(
          formatPctSummary(
            card.overallPercentages,
            card.totalValidVotes < MIN_PUBLIC_VOTES_FOR_PERCENTAGE
          )
        ),
        escapeCsvCell(
          card.ucapanVsPerilaku?.gapUcapanPerilakuPct !== null &&
            card.ucapanVsPerilaku?.gapUcapanPerilakuPct !== undefined
            ? `${card.ucapanVsPerilaku.gapUcapanPerilakuPct}%`
            : ''
        ),
      ].join(',')
    );

    const dims: Array<[string, SegmentRow[]]> = [
      ['Usia', card.segments.usia],
      ['Jenis Kelamin', card.segments.jenisKelamin],
      ['Pulau', card.segments.pulau],
      ['Provinsi', card.segments.provinsi],
      ['Kesibukan', card.segments.kesibukan],
    ];

    for (const [dimName, segRows] of dims) {
      for (const sr of segRows) {
        rows.push(
          [
            ...baseCols,
            escapeCsvCell(dimName),
            escapeCsvCell(sr.segment),
            escapeCsvCell(sr.n),
            escapeCsvCell(sr.insufficient ? 'Data belum cukup' : 'Cukup'),
            escapeCsvCell(formatPctSummary(sr.percentages, sr.insufficient)),
            escapeCsvCell(''),
          ].join(',')
        );
      }
    }
  }

  return [...metaLines, header, ...rows].join('\r\n');
}

// ============================================================
// IDEMPOTENT INITIAL SEED (K01–K20)
// ============================================================

export async function ensureInitialK01ToK20PollsSeeded(): Promise<{ insertedCount: number }> {
  await ensureDebateDbLoaded();

  const alreadySeeded = await getAdminKvSetting<{ done: boolean; at: string } | null>(
    KV_SEED_K01_K20_KEY,
    null
  );
  if (alreadySeeded?.done && memoryDb.cards.length > 0) {
    return { insertedCount: 0 };
  }

  const existingIds = new Set(memoryDb.cards.map((c) => c.id.toLowerCase()));
  const existingTitles = new Set(
    memoryDb.cards.map((c) => c.title.trim().toLowerCase())
  );

  const nowMs = Date.now();
  let insertedCount = 0;

  for (let i = 0; i < INITIAL_K01_K20_POLL_SEEDS.length; i += 1) {
    const entry = INITIAL_K01_K20_POLL_SEEDS[i];
    const id = `poll-${entry.code.toLowerCase()}`;
    const titleKey = entry.payload.title.trim().toLowerCase();
    if (existingIds.has(id) || existingTitles.has(titleKey)) {
      continue;
    }

    const validation = validateDebateCard({
      jenisKartu: entry.payload.jenisKartu,
      title: entry.payload.title,
      context: entry.payload.context,
      narrative: entry.payload.narrative,
      question: entry.payload.question,
      options: entry.payload.options.map((o, idx) => ({
        id: o.id || ['A', 'B', 'C', 'D'][idx] || `O${idx + 1}`,
        label: o.label,
      })),
      research: entry.payload.research,
      slides: entry.payload.slides,
      coverImageUrl: entry.payload.coverImageUrl ?? null,
      tujuanInsight: entry.payload.tujuanInsight,
      targetStatus: 'published',
    });

    if (validation.blockers.length > 0) {
      console.warn(
        `[DebatePollSeed] Skipping ${entry.code} due to validation blocker:`,
        validation.blockers[0].message
      );
      continue;
    }

    // Stagger timestamps so K01 is newest (top) down to K20
    const ts = new Date(nowMs - i * 60_000).toISOString();
    const record: DebatePollCardRecord = {
      id,
      slug: generateDebateSlug(entry.payload.title, entry.code.toLowerCase()),
      category: normalizeDebateCategory(entry.payload.category, memoryDb.settings.categories),
      title: stripEmojisFromText(entry.payload.title),
      context: stripEmojisFromText(entry.payload.context),
      narrative: stripEmojisFromText(entry.payload.narrative ?? entry.payload.context),
      question: stripEmojisFromText(entry.payload.question),
      options: normalizeOptions(entry.payload.options),
      isScale: Boolean(entry.payload.isScale),
      research: entry.payload.research ?? null,
      generationError: null,
      coverImageUrl: entry.payload.coverImageUrl ?? null,
      coverImagePrompt: entry.payload.coverImagePrompt ?? null,
      coverNeedsPhoto: false,
      coverPhotoStatus: 'ready',
      coverPhotoError: null,
      coverIsAiGenerated: true,
      slides: entry.payload.slides ?? [],
      isSponsored: false,
      sponsorName: null,
      status: 'published',
      scheduledAt: null,
      publishedAt: ts,
      isPollOfTheDay: entry.code === 'K01' && !memoryDb.pollOfTheDayId,
      impressions: 0,
      sharesCount: 0,
      savesCount: 0,
      tujuanInsight: entry.payload.tujuanInsight ?? '',
      jenisKartu: entry.payload.jenisKartu ?? 'RINGAN',
      kategoriIndustri: entry.payload.kategoriIndustri ?? 'Lainnya',
      pertanyaanPerilakuTerkait: entry.payload.pertanyaanPerilakuTerkait ?? null,
      pairedCardId: entry.pairedCardCode ? `poll-${entry.pairedCardCode.toLowerCase()}` : null,
      createdAt: ts,
      updatedAt: ts,
      createdBy: 'editorial-seed',
    };

    if (record.isPollOfTheDay) {
      memoryDb.pollOfTheDayId = record.id;
    }

    memoryDb.cards.push(record);
    existingIds.add(id);
    existingTitles.add(titleKey);
    insertedCount += 1;
  }

  if (insertedCount > 0) {
    await persistImmediately();
    await saveAdminKvSetting(KV_SEED_K01_K20_KEY, {
      done: true,
      at: new Date().toISOString(),
      count: insertedCount,
    }).catch(() => {});
    console.log(`[DebatePollSeed] Seeded ${insertedCount} polling cards (K01–K20).`);
  }

  return { insertedCount };
}

// ============================================================
// IDEMPOTENT BATCH 2 DRAFT SEED (K21–K40)
// ============================================================

export async function ensureBatchK21ToK40DraftPollsSeeded(): Promise<{ insertedCount: number }> {
  await ensureDebateDbLoaded();

  const alreadyPublished = await getAdminKvSetting<{ done: boolean; at: string; count?: number } | null>(
    KV_PUBLISH_K21_K40_KEY,
    null
  );
  if (alreadyPublished?.done) {
    return { insertedCount: 0 };
  }

  const byId = new Map(memoryDb.cards.map((c) => [c.id.toLowerCase(), c]));
  const existingTitles = new Set(
    memoryDb.cards.map((c) => c.title.trim().toLowerCase())
  );

  const nowMs = Date.now();
  let insertedCount = 0;
  let updatedCount = 0;

  for (let i = 0; i < BATCH_K21_K40_POLL_SEEDS.length; i += 1) {
    const entry = BATCH_K21_K40_POLL_SEEDS[i];
    const id = `poll-${entry.code.toLowerCase()}`;
    const existing = byId.get(id);
    const ts = new Date(nowMs - i * 60_000).toISOString();

    const normalizedOptions = normalizeOptions(entry.payload.options);
    const normalizedCategory = normalizeDebateCategory(
      entry.payload.category,
      memoryDb.settings.categories
    );
    const cleanTitle = stripEmDashes(stripEmojisFromText(entry.payload.title));
    const cleanContext = stripEmDashes(stripEmojisFromText(entry.payload.context));
    const cleanNarrative = stripEmDashes(
      stripEmojisFromText(entry.payload.narrative ?? entry.payload.context)
    );
    const cleanQuestion = stripEmDashes(stripEmojisFromText(entry.payload.question));
    const coverImageUrl = entry.payload.coverImageUrl ?? `/uploads/poll-covers/${entry.code.toLowerCase()}.webp`;

    const validation = validateDebateCard({
      jenisKartu: entry.payload.jenisKartu,
      title: cleanTitle,
      context: cleanContext,
      narrative: cleanNarrative,
      question: cleanQuestion,
      options: normalizedOptions.map((o) => ({ id: o.id, label: o.label })),
      research: entry.payload.research ?? null,
      slides: entry.payload.slides ?? [],
      coverImageUrl,
      tujuanInsight: entry.payload.tujuanInsight,
      targetStatus: 'published',
    });

    if (validation.blockers.length > 0) {
      console.warn(
        `[DebatePollSeed] Skipping publish ${entry.code} due to validation blocker:`,
        validation.blockers.map((b) => b.message).join(' | ')
      );
      continue;
    }

    if (existing) {
      if (existing.status !== 'published' || !existing.coverImageUrl) {
        existing.coverImageUrl = existing.coverImageUrl || coverImageUrl;
        existing.coverImageAlt = existing.coverImageAlt || entry.payload.coverImageAlt || null;
        existing.coverNeedsPhoto = false;
        existing.coverPhotoStatus = 'ready';
        existing.coverPhotoError = null;
        existing.coverIsAiGenerated = true;
        existing.research = entry.payload.research ?? existing.research;
        existing.slides = entry.payload.slides ?? existing.slides;
        existing.status = 'published';
        existing.publishedAt = existing.publishedAt || ts;
        existing.updatedAt = new Date().toISOString();
        updatedCount += 1;
      }
      continue;
    }

    const titleKey = cleanTitle.trim().toLowerCase();
    if (existingTitles.has(titleKey)) {
      continue;
    }

    const record: DebatePollCardRecord = {
      id,
      slug: generateDebateSlug(cleanTitle, entry.code.toLowerCase()),
      category: normalizedCategory,
      title: cleanTitle,
      context: cleanContext,
      narrative: cleanNarrative,
      question: cleanQuestion,
      options: normalizedOptions,
      allowMultiple: false,
      isScale: false,
      research: entry.payload.research ?? null,
      generationError: null,
      coverImageUrl,
      coverImagePrompt: entry.payload.coverImagePrompt ?? null,
      coverImageAlt: entry.payload.coverImageAlt ?? null,
      coverNeedsPhoto: false,
      coverPhotoStatus: 'ready',
      coverPhotoError: null,
      coverIsAiGenerated: true,
      slides: entry.payload.slides ?? [],
      isSponsored: false,
      sponsorName: null,
      isSensitive: false,
      status: 'published',
      scheduledAt: null,
      publishedAt: ts,
      isPollOfTheDay: false,
      impressions: 0,
      sharesCount: 0,
      savesCount: 0,
      tujuanInsight: entry.payload.tujuanInsight ?? '',
      jenisKartu: entry.payload.jenisKartu ?? 'RINGAN',
      kategoriIndustri: entry.payload.kategoriIndustri ?? 'Lainnya',
      pertanyaanPerilakuTerkait: null,
      pairedCardId: entry.pairedCardCode ? `poll-${entry.pairedCardCode.toLowerCase()}` : null,
      pairRole: entry.pairRole ?? null,
      tags: autoGenerateCardTags({
        title: cleanTitle,
        question: cleanQuestion,
        category: normalizedCategory,
        options: normalizedOptions,
        context: cleanContext,
        narrative: cleanNarrative,
      }),
      suggestedByNickname: null,
      suggestionId: null,
      factCheckApproved: false,
      createdAt: ts,
      updatedAt: ts,
      createdBy: 'editorial-batch2-seed',
    };

    memoryDb.cards.push(record);
    byId.set(id, record);
    existingTitles.add(titleKey);
    insertedCount += 1;
  }

  if (insertedCount > 0 || updatedCount > 0) {
    await persistImmediately();
    await saveAdminKvSetting(KV_SEED_K21_K40_KEY, {
      done: true,
      at: new Date().toISOString(),
      count: insertedCount + updatedCount,
    }).catch(() => {});
    await saveAdminKvSetting(KV_PUBLISH_K21_K40_KEY, {
      done: true,
      at: new Date().toISOString(),
      count: insertedCount + updatedCount,
    }).catch(() => {});
    console.log(
      `[DebatePollSeed] Published Batch 2 polling cards (K21–K40): inserted=${insertedCount}, promoted=${updatedCount}.`
    );
  }

  return { insertedCount: insertedCount + updatedCount };
}

// ============================================================
// P0 + FOLLOW-UP CLEANUP MIGRATION (Idempotent — repairs live DB + K01–K20)
// ============================================================

function matchOptionByKeywords(
  options: Array<{ id: string; label: string }>,
  patterns: RegExp[],
  fallbackIdx: number
): string {
  for (const re of patterns) {
    const found = options.find((o) => re.test(o.label));
    if (found) return found.id;
  }
  return options[fallbackIdx]?.id || options[0]?.id || 'A';
}

export async function ensureP0DataCleanupMigration(): Promise<{ updatedCount: number }> {
  await ensureDebateDbLoaded();

  const alreadyMigrated = await getAdminKvSetting<{ done: boolean; at: string } | null>(
    KV_P0_CLEANUP_KEY,
    null
  );

  const hasDirtyCard = memoryDb.cards.some((c) => {
    const cleaned = toSentenceCaseTitle(stripLeakedInternalTitleSuffix(c.title));
    if (cleaned !== c.title) return true;
    if (c.status === 'published' && !c.title.trim().endsWith('?')) return true;
    if (normalizeDebateCategory(c.category) !== c.category) return true;
    if (/^\s*tim\b/i.test(c.title) || /:\s*tim\b/i.test(c.title)) return true;
    if (c.id.toLowerCase() === 'poll-k01' && (c.title !== 'Martabak tebal atau tipis kering?' || c.options?.[0]?.label !== 'Tebal empuk' || c.options?.[1]?.label !== 'Tipis kering')) {
      return true;
    }
    if (c.id.toLowerCase() === 'poll-k09' && (c.title !== 'Nonton film asing: subtitle atau dubbing Indonesia?' || c.options?.[0]?.label !== 'Subtitle')) {
      return true;
    }
    if (c.status === 'published' && !c.coverImageUrl) return true;
    if (/kamera.*rapat|rapat.*online|on-cam/i.test(c.title) && !c.coverImageUrl) return true;
    const allCardText = [
      c.title,
      c.context,
      c.narrative,
      c.question,
      ...(c.options || []).map((o) => o.label),
      ...(c.slides || []).flatMap((s) => [s.label, s.body || '', ...(s.points || [])]),
      ...(c.research?.takeaway || []),
    ].join(' ');
    if (allCardText.includes('—')) return true;
    const slides = c.slides || [];
    if (
      slides.some(
        (s) =>
          s.heading === 'Hal praktis sebelum menentukan pilihan' ||
          (s.type === 'why_debated' && s.label !== 'Konteks') ||
          (s.type !== 'cover' && s.label === s.label.toUpperCase() && /[A-Z]/.test(s.label)) ||
          (s.type !== 'cover' && !checkSlideFits4x3At360px(s).fits) ||
          ((s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d') &&
            !validateTeamName(s.campName || s.label).valid)
      )
    ) {
      return true;
    }
    if (!checkTeamSlideOrderMatchesOptions(slides, c.options || []).matches) {
      return true;
    }
    if (
      /sambal di piring/i.test(c.title) &&
      /identitas|preferensi personal|didasari/i.test(`${c.narrative || ''} ${c.context || ''}`)
    ) {
      return true;
    }
    if (['poll-k11', 'poll-k12', 'poll-k13', 'poll-k14', 'poll-k17', 'poll-k18'].includes(c.id.toLowerCase()) && !c.pairedCardId) {
      return true;
    }
    return false;
  });

  const hasLegacySettingsCategories = memoryDb.settings.categories.some(
    (cat) => normalizeDebateCategory(cat) !== cat
  );

  if (alreadyMigrated?.done && !hasDirtyCard && !hasLegacySettingsCategories) {
    return { updatedCount: 0 };
  }

  if (hasLegacySettingsCategories) {
    memoryDb.settings.categories = Array.from(
      new Set(memoryDb.settings.categories.map((cat) => normalizeDebateCategory(cat)).filter(Boolean))
    );
  }

  const seedEntryMap = new Map(
    INITIAL_K01_K20_POLL_SEEDS.map((entry) => [`poll-${entry.code.toLowerCase()}`, entry])
  );

  let updatedCount = 0;
  const nowIso = new Date().toISOString();

  for (const card of memoryDb.cards) {
    let changed = false;

    // 1. Sync seeded K01–K20 cards with concise <=170 char slides, clean non-"Tim" titles, aligned option labels & pairs
    const seedEntry = seedEntryMap.get(card.id.toLowerCase());
    const seedPayload = seedEntry?.payload;
    if (seedPayload) {
      card.category = normalizeDebateCategory(seedPayload.category);
      card.title = toSentenceCaseTitle(stripLeakedInternalTitleSuffix(stripEmojisFromText(seedPayload.title)));
      card.context = stripEmDashes(stripEmojisFromText(seedPayload.context));
      card.narrative = stripEmDashes(stripEmojisFromText(seedPayload.narrative ?? seedPayload.context));
      card.question = toSentenceCaseTitle(stripEmojisFromText(seedPayload.question));
      if (
        (card.id.toLowerCase() === 'poll-k01' || card.id.toLowerCase() === 'poll-k09') &&
        Array.isArray(seedPayload.options) &&
        seedPayload.options.length === card.options.length
      ) {
        card.options = seedPayload.options.map((o, idx) => ({
          id: o.id ?? card.options[idx]?.id ?? `opt-${idx + 1}`,
          label: stripEmDashes(o.label),
        }));
      }
      card.research = seedPayload.research ?? card.research;
      card.slides = seedPayload.slides ?? card.slides;
      if (seedEntry?.pairedCardCode && !card.pairedCardId) {
        card.pairedCardId = `poll-${seedEntry.pairedCardCode.toLowerCase()}`;
      }
      if (!card.coverImageUrl && seedPayload.coverImageUrl) {
        card.coverImageUrl = seedPayload.coverImageUrl;
        card.coverNeedsPhoto = false;
        card.coverPhotoStatus = 'ready';
        card.coverPhotoError = null;
      }
      changed = true;
    }

    // 1b. Unify short category names on ALL cards
    const canonicalCat = normalizeDebateCategory(card.category);
    if (canonicalCat !== card.category) {
      card.category = canonicalCat;
      changed = true;
    }

    // 1c. Attach generated cover photo for "Kamera saat rapat online" if coverless
    if (/kamera.*rapat|rapat.*online|on-cam/i.test(card.title) && !card.coverImageUrl) {
      card.coverImageUrl = '/uploads/poll-covers/kamera-rapat-online.webp';
      card.coverNeedsPhoto = false;
      card.coverPhotoStatus = 'ready';
      card.coverPhotoError = null;
      card.coverIsAiGenerated = true;
      changed = true;
    }

    // 2. Strip leaked internal suffix " · RINGAN" / " · INSIGHT", leading "Tim ", em dashes, enforce sentence case & question mark
    let cleanTitle = toSentenceCaseTitle(
      stripLeakedInternalTitleSuffix(card.title)
        .replace(/^\s*tim\s+/i, '')
        .replace(/:\s*tim\s+/i, ': ')
        .trim()
    );
    if (cleanTitle && card.status === 'published' && !cleanTitle.endsWith('?')) {
      cleanTitle = `${cleanTitle.replace(/[.!]+$/, '')}?`;
    }
    if (cleanTitle && cleanTitle !== card.title) {
      card.title = cleanTitle;
      card.slug = generateDebateSlug(cleanTitle, card.id);
      if (Array.isArray(card.slides)) {
        card.slides = card.slides.map((s) =>
          s.type === 'cover' ? { ...s, heading: cleanTitle } : s
        );
      }
      changed = true;
    }

    // 3. Legacy live DB cards: casual narrative, intact <=3-word team names, verified sources, & exact option order
    if (/sambal di piring/i.test(card.title)) {
      const sambalNarrative =
        'Sepiring nasi hangat dan lauk gorengan baru mendarat di meja, lengkap dengan sambal di pinggirnya. Ada yang langsung aduk rata ke nasi, ada juga yang cocol sedikit-sedikit sesuai lauknya.';
      card.narrative = sambalNarrative;
      card.context = sambalNarrative;

      if (!card.coverImageUrl) {
        card.coverImageUrl = '/uploads/poll-covers/sambal-di-piring.webp';
        card.coverNeedsPhoto = false;
        card.coverPhotoStatus = 'ready';
        card.coverPhotoError = null;
        card.coverIsAiGenerated = true;
      }
      const campurId = matchOptionByKeywords(card.options, [/campur|aduk/i], 0);
      const cocolId = matchOptionByKeywords(card.options, [/cocol|pisah/i], 1);
      const tanpaId = card.options.find((o) =>
        /tidak|nggak|gak|tanpa|skip|bebas sambal|bukan/i.test(o.label)
      )?.id;
      const sambalResearch: DebateCardResearch = {
        pemicuTerkini:
          'Cara menyantap sambal di warung makan selalu memicu beda pendapat ringan: langsung diratakan ke nasi atau tetap di pinggir piring.',
        fakta: [],
        argumenPerOpsi: card.options.map((opt) => {
          if (opt.id === campurId) {
            return {
              optionId: opt.id,
              teamName: 'Tim dicampur',
              alasan: [
                'Rasa pedas dan gurih merata di tiap suapan dari awal sampai habis.',
                'Praktis tanpa harus bolak-balik menyendok sambal di pinggir piring.',
              ],
            };
          }
          if (opt.id === cocolId) {
            return {
              optionId: opt.id,
              teamName: 'Tim dicocol',
              alasan: [
                'Bisa atur tingkat pedas tiap suapan sesuai lauk yang dimakan.',
                'Tekstur nasi dan lauk renyah tidak cepat lembek terkena minyak sambal.',
              ],
            };
          }
          if (opt.id === tanpaId) {
            return {
              optionId: opt.id,
              teamName: 'Tim tanpa sambal',
              alasan: [
                'Rasa gurih asli lauk dan bumbu masakan lebih keluar tanpa tertutup pedas.',
                'Perut lebih aman dan makan tetap santai tanpa kepedasan.',
              ],
            };
          }
          return {
            optionId: opt.id,
            teamName: 'Tim ganti-ganti',
            alasan: [
              'Kalau lauknya ayam geprek langsung campur, tapi untuk gorengan lebih enak dicocol.',
              'Menyesuaikan level pedas sambal supaya makan tetap nikmat sampai suapan akhir.',
            ],
          };
        }),
        takeaway: [
          'Cicip sedikit dulu di pinggir piring untuk tes level pedas sebelum dicampur.',
          'Sambal berminyak lebih awet renyahnya kalau dicocol ke gorengan atau kerupuk.',
        ],
        researchedAt: nowIso,
      };
      card.research = sambalResearch;
      card.slides = buildSlidesFromResearch({
        title: card.title,
        narrative: card.narrative,
        research: sambalResearch,
        options: card.options,
      });
      changed = true;
    } else if (/gorengan terakhir/i.test(card.title)) {
      if (!card.coverImageUrl) {
        card.coverImageUrl = '/uploads/poll-covers/gorengan-terakhir.webp';
        card.coverNeedsPhoto = false;
        card.coverPhotoStatus = 'ready';
        card.coverPhotoError = null;
        card.coverIsAiGenerated = true;
      }
      const ambilId = matchOptionByKeywords(card.options, [/langsung|ambil|makan|sikat|comot/i], 0);
      const tanyaId = card.options.find((o) =>
        /tanya|tawar|izin|konfirmasi|bagi/i.test(o.label)
      )?.id;
      const biarId = card.options.find(
        (o) =>
          o.id !== ambilId &&
          o.id !== tanyaId &&
          /biar|rela|lewat|tahan|tinggal|nggak/i.test(o.label)
      )?.id;
      const gorenganResearch: DebateCardResearch = {
        pemicuTerkini:
          'Potongan gorengan terakhir di meja tongkrongan atau ruang rapat sering berakhir dingin karena semua orang saling sungkan.',
        fakta: [],
        argumenPerOpsi: card.options.map((opt) => {
          if (opt.id === ambilId) {
            return {
              optionId: opt.id,
              teamName: 'Tim langsung ambil',
              alasan: [
                'Sayang kalau mubazir dan dingin gara-gara semua orang saling tunggu.',
                'Habiskan saja biar piring cepat beres dan tidak ada makanan tersisa.',
              ],
            };
          }
          if (opt.id === tanyaId) {
            return {
              optionId: opt.id,
              teamName: 'Tim tanya dulu',
              alasan: [
                'Tanya sekali ke satu meja bikin suasana tetap sopan dan tidak canggung.',
                'Kalau ada teman lain yang mau juga, bisa langsung dipotong jadi dua.',
              ],
            };
          }
          if (opt.id === biarId || !tanyaId) {
            return {
              optionId: opt.id,
              teamName: 'Tim relakan',
              alasan: [
                'Menjaga sopan santun supaya tidak terlihat rakus di depan teman.',
                'Memberi kesempatan untuk teman yang baru datang atau belum kebagian.',
              ],
            };
          }
          return {
            optionId: opt.id,
            teamName: 'Tim relakan',
            alasan: [
              'Lebih tenang membiarkan teman lain yang masih lapar mengambil potongan terakhir.',
              'Menghindari rasa sungkan kalau ternyata masih ada yang mengincar.',
            ],
          };
        }),
        takeaway: [
          'Tawarkan sekali dengan santai, kalau tidak ada yang menjawab langsung habiskan saja.',
          'Membelah potongan terakhir jadi dua sering jadi jalan tengah paling cair di meja.',
        ],
        researchedAt: nowIso,
      };
      card.research = gorenganResearch;
      card.slides = buildSlidesFromResearch({
        title: card.title,
        narrative: card.narrative || card.context,
        research: gorenganResearch,
        options: card.options,
      });
      changed = true;
    } else if (/seberapa penting barang tiba besok/i.test(card.title)) {
      if (!card.coverImageUrl) {
        card.coverImageUrl = '/uploads/poll-covers/pengiriman-besok.webp';
        card.coverNeedsPhoto = false;
        card.coverPhotoStatus = 'ready';
        card.coverPhotoError = null;
        card.coverIsAiGenerated = true;
        changed = true;
      }
      const hasClickableSnapcart = (card.research?.fakta || []).some((f) =>
        Boolean(sanitizeSafeHttpUrl(f.url))
      );
      if (!hasClickableSnapcart) {
        const snapcartFact = {
          teks: 'Survei Snapcart mencatat 74% pembeli menimbang ongkir dan ketepatan kirim, sementara 64% menilai kecepatan kirim penting.',
          sumber: 'Snapcart / SWA',
          tahun: '2024',
          url: 'https://swa.co.id',
        };
        if (card.research) {
          card.research = {
            ...card.research,
            fakta: [
              snapcartFact,
              ...(card.research.fakta || []).filter((f) => Boolean(sanitizeSafeHttpUrl(f.url))),
            ],
          };
        } else {
          card.research = {
            fakta: [snapcartFact],
            pemicuTerkini: '',
            argumenPerOpsi: [],
            takeaway: [],
            researchedAt: nowIso,
          };
        }
        changed = true;
      } else if (card.research?.fakta?.[0] && card.research.fakta[0].teks.length > 130) {
        card.research = {
          ...card.research,
          fakta: [
            {
              ...card.research.fakta[0],
              teks: 'Survei Snapcart mencatat 74% pembeli menimbang ongkir dan ketepatan kirim, sementara 64% menilai kecepatan kirim penting.',
            },
            ...card.research.fakta.slice(1),
          ],
        };
        changed = true;
      }
    }

    // 4. For all non-seed cards not already rebuilt above: rebuild or sanitize, align team slides, & condense any >170 char slide
    const alreadyRebuiltLegacy =
      Boolean(seedPayload) ||
      /sambal di piring/i.test(card.title) ||
      /gorengan terakhir/i.test(card.title);

    if (!alreadyRebuiltLegacy) {
      if (
        card.research &&
        Array.isArray(card.research.argumenPerOpsi) &&
        card.research.argumenPerOpsi.length >= card.options.length
      ) {
        card.slides = buildSlidesFromResearch({
          title: card.title,
          narrative: card.narrative || card.context,
          research: card.research,
          options: card.options,
        });
        changed = true;
      } else if (Array.isArray(card.slides) && card.slides.length > 0) {
        const structuredRefs: StructuredSourceRef[] = (card.research?.fakta || [])
          .map((f) => {
            const url = sanitizeSafeHttpUrl(f.url);
            const { nama, tahun } = extractSourceNameAndYear(f.sumber || '', f.tahun);
            return nama && url ? { nama, tahun, url } : null;
          })
          .filter((x): x is StructuredSourceRef => Boolean(x));

        card.slides = card.slides.map((s, idx) => {
          const nextLabel = toSentenceCaseSlideLabel(
            s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d'
              ? s.campName || s.label
              : s.label,
            s.type
          );
          const nextHeading = s.type === 'cover' ? card.title : undefined;
          const nextSources =
            Array.isArray(s.sources) && s.sources.length > 0
              ? s.sources
              : s.type === 'why_debated' && structuredRefs.length > 0
                ? structuredRefs.slice(0, 2)
                : undefined;

          const isTeam =
            s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d';
          return {
            id: s.id || `slide-${idx + 1}`,
            type: s.type,
            label: nextLabel,
            ...(isTeam ? { campName: nextLabel } : {}),
            ...(nextHeading ? { heading: nextHeading } : {}),
            ...(s.body ? { body: stripEmDashes(s.body.trim()) } : {}),
            ...(Array.isArray(s.points) && s.points.length > 0
              ? { points: s.points.map((p) => stripEmDashes(p.trim())).filter(Boolean) }
              : {}),
            ...(s.source ? { source: stripEmDashes(s.source) } : {}),
            ...(nextSources && nextSources.length > 0 ? { sources: nextSources } : {}),
            ...(Array.isArray(s.linkedOptionIds) && s.linkedOptionIds.length > 0
              ? { linkedOptionIds: s.linkedOptionIds }
              : {}),
          };
        });
        changed = true;
      }
    }

    // 4b. Strip em dashes universally & normalize research team names
    const strippedCtx = stripEmDashes(card.context || '');
    const strippedNar = stripEmDashes(card.narrative || '');
    const strippedQ = toSentenceCaseTitle(card.question || '');
    if (strippedCtx !== card.context || strippedNar !== card.narrative || strippedQ !== card.question) {
      card.context = strippedCtx;
      card.narrative = strippedNar;
      card.question = strippedQ;
      changed = true;
    }
    if (card.research) {
      card.research = {
        ...card.research,
        pemicuTerkini: stripEmDashes(card.research.pemicuTerkini || ''),
        fakta: (card.research.fakta || []).map((f) => ({
          ...f,
          teks: stripEmDashes(f.teks || ''),
          sumber: stripEmDashes(f.sumber || ''),
        })),
        argumenPerOpsi: (card.research.argumenPerOpsi || []).map((a) => ({
          ...a,
          teamName: toSentenceCaseTeamName(a.teamName || ''),
          alasan: (a.alasan || []).map((al) => stripEmDashes(al)),
        })),
        takeaway: (card.research.takeaway || []).map((t) => stripEmDashes(t)),
      };
    }

    // 5. Final universal enforcement on EVERY card:
    //    (a) Team slides aligned 1:1 with card.options order with linkedOptionIds stamped
    //    (b) Every non-cover slide strictly fits 4:3 at 360px (<=170 chars, <=3 points) & clean labels
    if (Array.isArray(card.slides) && card.slides.length > 0) {
      const beforeOrder = checkTeamSlideOrderMatchesOptions(card.slides, card.options);
      if (!beforeOrder.matches) {
        card.slides = alignTeamSlidesToOptionOrder(card.slides, card.options);
        changed = true;
      }
      const condensedSlides = card.slides.map((s) => {
        const isTeam =
          s.type === 'side_a' || s.type === 'side_b' || s.type === 'side_c' || s.type === 'side_d';
        const cleanLabel = toSentenceCaseSlideLabel(isTeam ? s.campName || s.label : s.label, s.type);
        const cleanedSlide = {
          ...s,
          label: cleanLabel,
          ...(isTeam ? { campName: cleanLabel } : {}),
          ...(s.body ? { body: stripEmDashes(s.body) } : {}),
          ...(Array.isArray(s.points) ? { points: s.points.map((p) => stripEmDashes(p)) } : {}),
        };
        if (cleanedSlide.type === 'cover') return cleanedSlide;
        if (!checkSlideFits4x3At360px(cleanedSlide).fits) {
          changed = true;
          return condenseSlideToFit4x3(cleanedSlide);
        }
        return cleanedSlide;
      });
      card.slides = condensedSlides;
    }

    // 6. Block coverless or unsourced-stat cards from remaining published
    if (card.status === 'published' && !card.coverImageUrl) {
      card.status = 'draft';
      card.coverNeedsPhoto = true;
      card.coverPhotoStatus = 'missing';
      changed = true;
    }

    if (card.status === 'published') {
      const clickableSources = (card.research?.fakta || []).filter((f) =>
        Boolean(f.sumber?.trim() && sanitizeSafeHttpUrl(f.url))
      );
      const slideSources = (card.slides || []).flatMap((s) =>
        (s.sources || []).filter((ref) => Boolean(ref.nama?.trim() && sanitizeSafeHttpUrl(ref.url)))
      );
      const allText = [
        card.narrative || card.context,
        ...(card.slides || []).flatMap((s) => [s.body || '', ...(s.points || [])]),
      ].join(' ');
      if (hasUnsourcedStatClaim(allText) && clickableSources.length === 0 && slideSources.length === 0) {
        card.status = 'draft';
        changed = true;
      }
    }

    if (changed) {
      card.updatedAt = nowIso;
      updatedCount += 1;
    }
  }

  // 7. Ensure attitude-behavior pairs are linked bidirectionally (by ID or title keywords)
  const titlePairs: Array<[RegExp, RegExp]> = [
    [/diskon langsung vs poin/i, /inget transaksi terakhir.*promo/i],
    [/mau cek total uang jajan/i, /minggu ini sempat hitung uang jajan/i],
    [/sabun cuci piring habis/i, /terakhir beli sabun cuci piring/i],
  ];
  for (const [attRe, behRe] of titlePairs) {
    const attCard = memoryDb.cards.find((c) => attRe.test(c.title));
    const behCard = memoryDb.cards.find((c) => behRe.test(c.title));
    if (attCard && behCard && attCard.id !== behCard.id) {
      if (attCard.pairedCardId !== behCard.id) {
        attCard.pairedCardId = behCard.id;
        attCard.updatedAt = nowIso;
        updatedCount += 1;
      }
      if (behCard.pairedCardId !== attCard.id) {
        behCard.pairedCardId = attCard.id;
        behCard.updatedAt = nowIso;
        updatedCount += 1;
      }
    }
  }

  // 8. Sync stored comment team badges so updated team names appear in comment badges & summary too
  const syncedComments = await syncCommentTeamNamesForCards(memoryDb.cards);

  await persistImmediately();
  await saveAdminKvSetting(KV_P0_CLEANUP_KEY, {
    done: true,
    at: nowIso,
    updatedCount,
    syncedComments,
  }).catch(() => {});

  if (updatedCount > 0 || syncedComments > 0) {
    console.log(
      `[P1Cleanup] Migrated and cleaned ${updatedCount} polling cards (${syncedComments} comment badges synced).`
    );
  }
  return { updatedCount };
}

const VALID_AGE_GROUP_SET = new Set<string>(AGE_RANGE_OPTIONS);

/**
 * Builds the PUBLIC (real-data only) Lagi Ramai payload.
 * Strictly isolated from demo data — never falls back to simulation data.
 * Privacy guarantee:
 * - Age-group cohorts with < 30 unique valid participants are stripped BEFORE serialization.
 * - Participants without an age group remain in overall totals and are never guessed into a cohort.
 * - Top Poin includes only opted-in users with display alias & points (zero PII).
 */
export async function buildPublicLagiRamaiData(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): Promise<LagiRamaiPayload> {
  await ensureDebateDbLoaded();

  const readerProfile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);
  if (readerProfile) {
    for (const aid of readerProfile.anonymousIds) linkedAnons.add(aid);
  }
  const effectiveUid = params.userId || readerProfile?.userId || null;

  const eligibleCards = memoryDb.cards.filter(
    (c) => !c.isTest && (c.status === 'published' || c.status === 'archived')
  );

  // Deduplicate unique valid participants per card (exclude suspicious & admin/test votes)
  const validVotesByCard = new Map<string, DebatePollVoteRecord[]>();
  const seenParticipantPerCard = new Map<string, Set<string>>();

  for (const v of memoryDb.votes) {
    if (v.isSuspicious || v.isAdminOrTest) continue;
    const participantKey = v.userId ? `uid:${v.userId}` : `anon:${v.anonymousId}`;
    let seen = seenParticipantPerCard.get(v.cardId);
    if (!seen) {
      seen = new Set<string>();
      seenParticipantPerCard.set(v.cardId, seen);
    }
    if (seen.has(participantKey)) continue;
    seen.add(participantKey);

    let bucket = validVotesByCard.get(v.cardId);
    if (!bucket) {
      bucket = [];
      validVotesByCard.set(v.cardId, bucket);
    }
    bucket.push(v);
  }

  interface AggregatedCard {
    card: DebatePollCardRecord;
    totalParticipants: number;
    overallStats: ReturnType<typeof computeOptionStats>;
    userChoice: string | null;
    ageBuckets: Record<AgeRangeOption, { total: number; counts: Record<string, number> }>;
  }

  const aggregated: AggregatedCard[] = [];

  for (const card of eligibleCards) {
    const votes = validVotesByCard.get(card.id) || [];
    if (votes.length === 0) continue;

    const validOptionIds = new Set(card.options.map((o) => o.id));
    const overallCounts: Record<string, number> = {};
    for (const opt of card.options) overallCounts[opt.id] = 0;

    const ageBuckets = {} as Record<
      AgeRangeOption,
      { total: number; counts: Record<string, number> }
    >;
    for (const age of AGE_RANGE_OPTIONS) {
      const counts: Record<string, number> = {};
      for (const opt of card.options) counts[opt.id] = 0;
      ageBuckets[age] = { total: 0, counts };
    }

    let totalParticipants = 0;
    let userChoice: string | null = null;

    for (const v of votes) {
      if (!validOptionIds.has(v.choice)) continue;
      totalParticipants += 1;
      overallCounts[v.choice] = (overallCounts[v.choice] ?? 0) + 1;

      if (
        !userChoice &&
        (linkedAnons.has(v.anonymousId) || (effectiveUid && v.userId === effectiveUid))
      ) {
        userChoice = v.choice;
      }

      const rawAge =
        v.ageRange ?? findReaderProfile(v.anonymousId, v.userId)?.ageRange ?? null;
      if (rawAge && VALID_AGE_GROUP_SET.has(rawAge)) {
        const ageKey = rawAge as AgeRangeOption;
        ageBuckets[ageKey].total += 1;
        ageBuckets[ageKey].counts[v.choice] = (ageBuckets[ageKey].counts[v.choice] ?? 0) + 1;
      }
      // Participants without age stay in totalParticipants / overallCounts only!
    }

    if (totalParticipants === 0) continue;

    const overallStats = computeOptionStats(
      card.options.map((o) => ({ id: o.id, label: o.label, votes: overallCounts[o.id] ?? 0 })),
      totalParticipants
    );

    aggregated.push({
      card,
      totalParticipants,
      overallStats,
      userChoice,
      ageBuckets,
    });
  }

  // 1. Top Polling (max 10, sorted by totalParticipants desc, consistent deterministic tie-break)
  const sortedTop = [...aggregated].sort(
    (a, b) =>
      b.totalParticipants - a.totalParticipants || a.card.id.localeCompare(b.card.id, 'id')
  );

  const topPolls: LagiRamaiTopPollItem[] = sortedTop
    .slice(0, LAGI_RAMAI_TOP_LIMIT)
    .map((entry, idx) => ({
      rank: idx + 1,
      cardId: entry.card.id,
      slug: entry.card.slug,
      title: toSentenceCaseTitle(entry.card.title),
      category: entry.card.category,
      status: entry.card.status === 'published' ? 'open' : 'closed',
      coverImageUrl: entry.card.coverImageUrl ?? null,
      coverIsAiGenerated: Boolean(entry.card.coverIsAiGenerated),
      totalParticipants: entry.totalParticipants,
      options: entry.overallStats.stats,
      topOptionIds: entry.overallStats.topOptionIds,
      isTie: entry.overallStats.isTie,
      userHasVoted: Boolean(entry.userChoice),
      userChoice: entry.userChoice,
    }));

  // 2. Menurut Usia (max 10 per age group; STRICT >= 30 filter enforced server-side!)
  const byAgeGroup = {} as Record<AgeRangeOption, LagiRamaiAgePollItem[]>;

  for (const ageGroup of AGE_RANGE_OPTIONS) {
    const qualifying: Array<Omit<LagiRamaiAgePollItem, 'rank'>> = [];

    for (const entry of aggregated) {
      const bucket = entry.ageBuckets[ageGroup];
      // Strict privacy threshold: <= 29 participants MUST NOT be sent to browser
      if (!bucket || bucket.total < MIN_AGE_GROUP_PARTICIPANTS) continue;

      const groupComputed = computeOptionStats(
        entry.card.options.map((o) => ({
          id: o.id,
          label: o.label,
          votes: bucket.counts[o.id] ?? 0,
        })),
        bucket.total
      );

      const topOpt =
        groupComputed.stats.find((s) => s.id === groupComputed.topOptionIds[0]) ??
        groupComputed.stats[0];
      const overallMatching = entry.overallStats.stats.find((s) => s.id === topOpt.id);

      qualifying.push({
        cardId: entry.card.id,
        slug: entry.card.slug,
        title: toSentenceCaseTitle(entry.card.title),
        category: entry.card.category,
        coverImageUrl: entry.card.coverImageUrl ?? null,
        coverIsAiGenerated: Boolean(entry.card.coverIsAiGenerated),
        ageGroup,
        groupTotalParticipants: bucket.total,
        options: groupComputed.stats,
        topOptionId: topOpt.id,
        topOptionLabel: topOpt.label,
        topOptionVotes: topOpt.votes,
        topOptionPercentage: topOpt.percentage,
        topOptionIds: groupComputed.topOptionIds,
        isTie: groupComputed.isTie,
        overallTopOptionPercentage: overallMatching ? overallMatching.percentage : null,
        overallTotalParticipants: entry.totalParticipants,
      });
    }

    qualifying.sort(
      (a, b) =>
        b.groupTotalParticipants - a.groupTotalParticipants ||
        b.overallTotalParticipants - a.overallTotalParticipants ||
        a.cardId.localeCompare(b.cardId, 'id')
    );

    byAgeGroup[ageGroup] = qualifying
      .slice(0, LAGI_RAMAI_TOP_LIMIT)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  // 3. Top Poin (opt-in only, max 10, zero PII)
  const leaderboard = getPublicTopPointsLeaderboard(params.anonymousId, params.userId);

  return {
    periodLabel: 'Sepanjang waktu',
    isDemo: false,
    topPolls,
    byAgeGroup,
    topPoints: leaderboard.topPoints,
    currentUserOptedIn: leaderboard.currentUserOptedIn,
    currentUserAlias: leaderboard.currentUserAlias,
  };
}

// ============================================================
// KOLEKSI (STICKER COLLECTION) & STICKER ASSET BACKFILL
// ============================================================

export interface AdminWargaCardRow {
  id: WargaCardId;
  order: number;
  name: string;
  categoryLabel: string;
  kind: 'category' | 'special';
  bgColor: string;
  goldBgColor: string;
  visualConcept: string;
  assetUrl: string;
  exists: boolean;
  sizeBytes: number;
  width: number;
  height: number;
  updatedAt: string | null;
  regularOwnersCount: number;
  goldOwnersCount: number;
}

export interface AdminWargaCardsOverview {
  totalCards: number;
  assetsReadyCount: number;
  maxAssetBudgetBytes: number;
  sizeStats: {
    minBytes: number;
    avgBytes: number;
    maxBytes: number;
  };
  items: AdminWargaCardRow[];
}

/**
 * Backfills historical votes with participantCountAtVote = current poll participant count
 * and marks participantCountBackfilled = true so no "+N" badge shows until a NEW vote arrives.
 */
export async function ensureVoteParticipantCountsBackfilled(): Promise<{ backfilledCount: number }> {
  await ensureDebateDbLoaded();
  const countByCard = getCardVoteCountMap();
  let backfilledCount = 0;

  for (const vote of memoryDb.votes) {
    if (typeof vote.participantCountAtVote !== 'number') {
      const currentCount = Math.max(1, countByCard.get(vote.cardId) ?? 1);
      vote.participantCountAtVote = currentCount;
      vote.participantCountBackfilled = true;
      backfilledCount += 1;
    }
  }

  if (backfilledCount > 0) {
    await persistImmediately();
    console.log(`[Koleksi] Backfilled participantCountAtVote on ${backfilledCount} historical votes.`);
  }
  return { backfilledCount };
}

/**
 * Backfills Koleksi V2 eligibility on historical votes where read/dwell data was not yet recorded.
 * Non-sponsored, non-test legacy votes count as qualifying and are marked as backfilled.
 */
export async function ensureVoteEligibilityBackfilled(): Promise<{ backfilledCount: number }> {
  await ensureDebateDbLoaded();
  const cardById = new Map(memoryDb.cards.map((c) => [c.id, c]));
  let backfilledCount = 0;

  for (const vote of memoryDb.votes) {
    if (typeof vote.qualifiesForKoleksi !== 'boolean') {
      const card = cardById.get(vote.cardId);
      const eligible = Boolean(!vote.isSuspicious && card && !card.isSponsored && !card.isTest);
      vote.qualifiesForKoleksi = eligible;
      vote.koleksiEligibilityBackfilled = true;
      backfilledCount += 1;
    }
  }

  if (backfilledCount > 0) {
    await persistImmediately();
    console.log(`[Koleksi V2] Backfilled qualifiesForKoleksi on ${backfilledCount} historical votes.`);
  }
  return { backfilledCount };
}

function getKoleksiSeenAtForActorKeys(keys: string[]): number {
  const seenMap = memoryDb.koleksiSeenAt || {};
  let maxMs = 0;
  for (const k of keys) {
    const raw = seenMap[k];
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
  }
  return maxMs;
}

function isVoteQualifyingV2(vote: DebatePollVoteRecord, card: DebatePollCardRecord): boolean {
  if (vote.isSuspicious || card.isSponsored || card.isTest) return false;
  if (typeof vote.qualifiesForKoleksi === 'boolean') return vote.qualifiesForKoleksi;
  if (vote.openedContextSlide) return true;
  if (typeof vote.timeToVoteMs === 'number' && vote.timeToVoteMs >= QUALIFYING_MIN_DWELL_MS) {
    return true;
  }
  // Legacy votes predating V2 rollout default to qualifying
  return vote.openedContextSlide === undefined && vote.koleksiEligibilityBackfilled !== false;
}

function computeKoleksiSnapshotSync(params: {
  linkedAnons: Set<string>;
  effectiveUid: string | null;
}): {
  cards: KoleksiCardItem[];
  ownedCount: number;
  goldCount: number;
  unlockedCategoryCount: number;
  latestUnlockMs: number;
  allAnsweredPollsNewestFirst: KoleksiAnsweredPollItem[];
} {
  const cardById = new Map(memoryDb.cards.map((c) => [c.id, c]));
  const countByCard = getCardVoteCountMap();

  // Deduplicate strictly by pollId (earliest non-suspicious vote wins; sponsored & test polls excluded)
  const voteByPollId = new Map<string, DebatePollVoteRecord>();
  for (const v of memoryDb.votes) {
    if (v.isSuspicious) continue;
    if (!(params.linkedAnons.has(v.anonymousId) || (params.effectiveUid && v.userId === params.effectiveUid))) {
      continue;
    }
    const card = cardById.get(v.cardId);
    if (!card || card.isSponsored || card.isTest) continue;

    const prev = voteByPollId.get(v.cardId);
    if (!prev) {
      voteByPollId.set(v.cardId, v);
    } else if ((Date.parse(v.timestamp) || 0) < (Date.parse(prev.timestamp) || 0)) {
      voteByPollId.set(v.cardId, v);
    }
  }

  const answeredByCategory = new Map<string, KoleksiAnsweredPollItem[]>();
  const qualifyingVotesAll: Array<{ ts: string; ms: number; category: string }> = [];
  const qualifyingByCategory = new Map<string, Array<{ ts: string; ms: number }>>();
  const allAnsweredPolls: KoleksiAnsweredPollItem[] = [];

  for (const [pollId, vote] of voteByPollId.entries()) {
    const card = cardById.get(pollId);
    if (!card) continue;

    const summary = buildPublicVoteSummaryForCard({
      card,
      anonymousId: vote.anonymousId,
      userId: vote.userId,
    });
    const participantCountNow = Math.max(1, countByCard.get(pollId) ?? summary.totalVotes ?? 1);
    const participantCountAtVote =
      typeof vote.participantCountAtVote === 'number' && vote.participantCountAtVote > 0
        ? vote.participantCountAtVote
        : participantCountNow;
    const newParticipants = Math.max(0, participantCountNow - participantCountAtVote);
    const userOption = card.options.find((o) => o.id === vote.choice);
    const qualifies = isVoteQualifyingV2(vote, card);

    const canonicalCategory = normalizeDebateCategory(card.category);
    const answeredItem: KoleksiAnsweredPollItem = {
      pollId: card.id,
      slug: card.slug,
      title: card.title,
      category: canonicalCategory,
      votedAt: vote.timestamp,
      userChoice: vote.choice,
      userChoiceLabel: userOption?.label || vote.choice,
      totalVotes: summary.totalVotes,
      showPercentages: summary.showPercentages,
      participantCountAtVote,
      participantCountNow,
      newParticipants,
      isBackfilled: Boolean(vote.participantCountBackfilled),
      qualifiesForKoleksi: qualifies,
      options: card.options.map((o) => ({
        id: o.id,
        label: o.label,
        count: summary.optionCounts[o.id] ?? 0,
        percentage: summary.optionPercentages[o.id] ?? 0,
      })),
    };

    allAnsweredPolls.push(answeredItem);
    const catList = answeredByCategory.get(canonicalCategory) || [];
    catList.push(answeredItem);
    answeredByCategory.set(canonicalCategory, catList);

    if (qualifies) {
      const ms = Date.parse(vote.timestamp) || 0;
      qualifyingVotesAll.push({ ts: vote.timestamp, ms, category: canonicalCategory });
      const qCat = qualifyingByCategory.get(canonicalCategory) || [];
      qCat.push({ ts: vote.timestamp, ms });
      qualifyingByCategory.set(canonicalCategory, qCat);
    }
  }

  qualifyingVotesAll.sort((a, b) => a.ms - b.ms);
  for (const list of qualifyingByCategory.values()) {
    list.sort((a, b) => a.ms - b.ms);
  }
  allAnsweredPolls.sort((a, b) => (Date.parse(b.votedAt) || 0) - (Date.parse(a.votedAt) || 0));
  for (const list of answeredByCategory.values()) {
    list.sort((a, b) => (Date.parse(b.votedAt) || 0) - (Date.parse(a.votedAt) || 0));
  }

  // First pass: evaluate the 10 category cards so we know how many categories are unlocked (for Si Peta)
  const categoryUnlockTimes: number[] = [];
  const categoryTierMap = new Map<
    WargaCardId,
    {
      tier: WargaCardTier;
      qualifyingCount: number;
      unlockedAt: string | null;
      goldUnlockedAt: string | null;
    }
  >();

  for (const def of WARGA_KURIOZ_CARDS) {
    if (def.kind !== 'category' || !def.category) continue;
    const qList = qualifyingByCategory.get(def.category) || [];
    const qCount = qList.length;
    let tier: WargaCardTier = 'locked';
    let unlockedAt: string | null = null;
    let goldUnlockedAt: string | null = null;

    if (qCount >= GOLD_CARD_THRESHOLD) {
      tier = 'gold';
      unlockedAt = qList[REGULAR_CARD_THRESHOLD - 1]?.ts ?? null;
      goldUnlockedAt = qList[GOLD_CARD_THRESHOLD - 1]?.ts ?? null;
      if (qList[REGULAR_CARD_THRESHOLD - 1]) {
        categoryUnlockTimes.push(qList[REGULAR_CARD_THRESHOLD - 1].ms);
      }
    } else if (qCount >= REGULAR_CARD_THRESHOLD) {
      tier = 'regular';
      unlockedAt = qList[REGULAR_CARD_THRESHOLD - 1]?.ts ?? null;
      if (qList[REGULAR_CARD_THRESHOLD - 1]) {
        categoryUnlockTimes.push(qList[REGULAR_CARD_THRESHOLD - 1].ms);
      }
    }

    categoryTierMap.set(def.id, { tier, qualifyingCount: qCount, unlockedAt, goldUnlockedAt });
  }

  categoryUnlockTimes.sort((a, b) => a - b);
  const unlockedCategoryCount = categoryUnlockTimes.length;

  let ownedCount = 0;
  let goldCount = 0;
  let latestUnlockMs = 0;

  const cards: KoleksiCardItem[] = WARGA_KURIOZ_CARDS.map((def) => {
    if (def.kind === 'category' && def.category) {
      const st = categoryTierMap.get(def.id)!;
      const polls = answeredByCategory.get(def.category) || [];
      const newParticipantsTotal = polls.reduce((sum, p) => sum + p.newParticipants, 0);
      if (st.tier !== 'locked') ownedCount += 1;
      if (st.tier === 'gold') goldCount += 1;
      const latestTs = st.goldUnlockedAt || st.unlockedAt;
      if (latestTs) {
        const ms = Date.parse(latestTs) || 0;
        if (ms > latestUnlockMs) latestUnlockMs = ms;
      }

      return {
        id: def.id,
        order: def.order,
        name: def.name,
        categoryLabel: def.categoryLabel,
        category: def.category,
        kind: 'category',
        bgColor: def.bgColor,
        goldBgColor: def.goldBgColor,
        assetUrl: def.assetUrl,
        tier: st.tier,
        qualifyingCount: st.qualifyingCount,
        targetForRegular: REGULAR_CARD_THRESHOLD,
        targetForGold: GOLD_CARD_THRESHOLD,
        unlockedAt: st.unlockedAt,
        goldUnlockedAt: st.goldUnlockedAt,
        lockedRequirementText: getLockedRequirementCopy(def, st.qualifyingCount, unlockedCategoryCount),
        newParticipantsTotal,
        answeredPollsCount: polls.length,
        answeredPolls: polls,
      };
    }

    if (def.id === 'valo') {
      // Valo unlocks automatically on the user's 1st saved non-sponsored, non-test vote
      const unlocked = allAnsweredPolls.length >= 1;
      const earliestAnswered = unlocked
        ? allAnsweredPolls[allAnsweredPolls.length - 1]
        : null;
      const unlockedAt = earliestAnswered?.votedAt ?? null;
      if (unlocked) {
        ownedCount += 1;
        const ms = unlockedAt ? Date.parse(unlockedAt) || 0 : 0;
        if (ms > latestUnlockMs) latestUnlockMs = ms;
      }
      const newParticipantsTotal = allAnsweredPolls.reduce((sum, p) => sum + p.newParticipants, 0);
      return {
        id: def.id,
        order: def.order,
        name: def.name,
        categoryLabel: 'Spesial',
        category: null,
        kind: 'special',
        bgColor: def.bgColor,
        goldBgColor: def.goldBgColor,
        assetUrl: def.assetUrl,
        tier: unlocked ? 'regular' : 'locked',
        qualifyingCount: allAnsweredPolls.length,
        targetForRegular: 1,
        targetForGold: null,
        unlockedAt,
        goldUnlockedAt: null,
        lockedRequirementText: getLockedRequirementCopy(def, allAnsweredPolls.length, unlockedCategoryCount),
        newParticipantsTotal,
        answeredPollsCount: allAnsweredPolls.length,
        answeredPolls: allAnsweredPolls.slice(0, 15),
      };
    }

    // Special card: Si Peta (unlocked once user owns cards from 5 different categories)
    const unlocked = unlockedCategoryCount >= SI_PETA_CATEGORY_THRESHOLD;
    const unlockMs = unlocked ? categoryUnlockTimes[SI_PETA_CATEGORY_THRESHOLD - 1] : 0;
    const unlockedAt = unlocked && unlockMs > 0 ? new Date(unlockMs).toISOString() : null;
    if (unlocked) {
      ownedCount += 1;
      if (unlockMs > latestUnlockMs) latestUnlockMs = unlockMs;
    }
    const newParticipantsTotal = allAnsweredPolls.reduce((sum, p) => sum + p.newParticipants, 0);
    return {
      id: def.id,
      order: def.order,
      name: def.name,
      categoryLabel: 'Spesial',
      category: null,
      kind: 'special',
      bgColor: def.bgColor,
      goldBgColor: def.goldBgColor,
      assetUrl: def.assetUrl,
      tier: unlocked ? 'regular' : 'locked',
      qualifyingCount: unlockedCategoryCount,
      targetForRegular: SI_PETA_CATEGORY_THRESHOLD,
      targetForGold: null,
      unlockedAt,
      goldUnlockedAt: null,
      lockedRequirementText: getLockedRequirementCopy(def, unlockedCategoryCount, unlockedCategoryCount),
      newParticipantsTotal,
      answeredPollsCount: allAnsweredPolls.length,
      answeredPolls: allAnsweredPolls.slice(0, 15),
    };
  });

  return {
    cards,
    ownedCount,
    goldCount,
    unlockedCategoryCount,
    latestUnlockMs,
    allAnsweredPollsNewestFirst: allAnsweredPolls,
  };
}

export async function getReaderKoleksi(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): Promise<KoleksiPayload> {
  await ensureDebateDbLoaded();
  const profile = findReaderProfile(params.anonymousId, params.userId);
  const linkedAnons = new Set<string>();
  if (params.anonymousId) linkedAnons.add(params.anonymousId);
  if (profile) {
    for (const a of profile.anonymousIds) linkedAnons.add(a);
  }
  const effectiveUid = params.userId || profile?.userId || null;

  const actorKeys: string[] = [];
  if (effectiveUid) actorKeys.push(`uid:${effectiveUid}`);
  for (const a of linkedAnons) actorKeys.push(`anon:${a}`);

  const snapshot = computeKoleksiSnapshotSync({ linkedAnons, effectiveUid });
  const lastSeenMs = getKoleksiSeenAtForActorKeys(actorKeys);
  const hasUnseenCard = snapshot.ownedCount > 0 && snapshot.latestUnlockMs > lastSeenMs;

  const recentOwnedCards = snapshot.cards
    .filter((c) => c.tier !== 'locked')
    .sort((a, b) => {
      const aMs = Date.parse(a.goldUnlockedAt || a.unlockedAt || '') || 0;
      const bMs = Date.parse(b.goldUnlockedAt || b.unlockedAt || '') || 0;
      return bMs - aMs;
    })
    .slice(0, 6);

  return {
    ownedCount: snapshot.ownedCount,
    totalCards: WARGA_KURIOZ_CARDS.length,
    goldCount: snapshot.goldCount,
    unlockedCategoryCount: snapshot.unlockedCategoryCount,
    hasUnseenCard,
    shareCode: profile?.shareCode ?? null,
    cards: snapshot.cards,
    recentOwnedCards,
  };
}

export async function markReaderKoleksiSeen(params: {
  anonymousId?: string | null;
  userId?: string | null;
}): Promise<void> {
  await ensureDebateDbLoaded();
  const profile = findReaderProfile(params.anonymousId, params.userId);
  const nowIso = new Date().toISOString();
  if (!memoryDb.koleksiSeenAt) memoryDb.koleksiSeenAt = {};

  const effectiveUid = params.userId || profile?.userId || null;
  if (effectiveUid) {
    memoryDb.koleksiSeenAt[`uid:${effectiveUid}`] = nowIso;
  }
  if (params.anonymousId) {
    memoryDb.koleksiSeenAt[`anon:${params.anonymousId}`] = nowIso;
  }
  if (profile) {
    for (const a of profile.anonymousIds) {
      memoryDb.koleksiSeenAt[`anon:${a}`] = nowIso;
    }
  }
  schedulePersist();
}

export async function listAdminWargaCardsOverview(): Promise<AdminWargaCardsOverview> {
  await ensureDebateDbLoaded();
  await ensureAllWargaAssetsGenerated(false);

  const cardById = new Map(memoryDb.cards.map((c) => [c.id, c]));

  // Aggregate unique qualifying polls per actor -> per category
  const actorCatPolls = new Map<string, Map<string, Set<string>>>();
  const actorQualifyingTotal = new Map<string, Set<string>>();

  for (const v of memoryDb.votes) {
    const card = cardById.get(v.cardId);
    if (!card || !isVoteQualifyingV2(v, card)) continue;
    const actorKey = v.userId ? `uid:${v.userId}` : `anon:${v.anonymousId}`;

    let totalSet = actorQualifyingTotal.get(actorKey);
    if (!totalSet) {
      totalSet = new Set<string>();
      actorQualifyingTotal.set(actorKey, totalSet);
    }
    totalSet.add(card.id);

    let catMap = actorCatPolls.get(actorKey);
    if (!catMap) {
      catMap = new Map<string, Set<string>>();
      actorCatPolls.set(actorKey, catMap);
    }
    let pollSet = catMap.get(card.category);
    if (!pollSet) {
      pollSet = new Set<string>();
      catMap.set(card.category, pollSet);
    }
    pollSet.add(card.id);
  }

  const regularOwnersByCard = new Map<WargaCardId, number>();
  const goldOwnersByCard = new Map<WargaCardId, number>();

  for (const [actorKey, totalSet] of actorQualifyingTotal.entries()) {
    if (totalSet.size >= 1) {
      regularOwnersByCard.set('valo', (regularOwnersByCard.get('valo') || 0) + 1);
    }
    const catMap = actorCatPolls.get(actorKey);
    let unlockedCats = 0;
    if (catMap) {
      for (const [category, pollSet] of catMap.entries()) {
        const def = getWargaCardForCategory(category);
        if (!def) continue;
        if (pollSet.size >= REGULAR_CARD_THRESHOLD) {
          unlockedCats += 1;
          regularOwnersByCard.set(def.id, (regularOwnersByCard.get(def.id) || 0) + 1);
        }
        if (pollSet.size >= GOLD_CARD_THRESHOLD) {
          goldOwnersByCard.set(def.id, (goldOwnersByCard.get(def.id) || 0) + 1);
        }
      }
    }
    if (unlockedCats >= SI_PETA_CATEGORY_THRESHOLD) {
      regularOwnersByCard.set('si-peta', (regularOwnersByCard.get('si-peta') || 0) + 1);
    }
  }

  const sizes: number[] = [];
  let assetsReadyCount = 0;

  const items: AdminWargaCardRow[] = WARGA_KURIOZ_CARDS.map((def) => {
    const info = getWargaAssetInfo(def.id);
    if (info.exists && info.sizeBytes > 0) {
      assetsReadyCount += 1;
      sizes.push(info.sizeBytes);
    }
    return {
      id: def.id,
      order: def.order,
      name: def.name,
      categoryLabel: def.categoryLabel,
      kind: def.kind,
      bgColor: def.bgColor,
      goldBgColor: def.goldBgColor,
      visualConcept: def.visualConcept,
      assetUrl: info.assetUrl,
      exists: info.exists,
      sizeBytes: info.sizeBytes,
      width: info.width,
      height: info.height,
      updatedAt: info.updatedAt,
      regularOwnersCount: regularOwnersByCard.get(def.id) || 0,
      goldOwnersCount: goldOwnersByCard.get(def.id) || 0,
    };
  });

  const minBytes = sizes.length > 0 ? Math.min(...sizes) : 0;
  const maxBytes = sizes.length > 0 ? Math.max(...sizes) : 0;
  const avgBytes =
    sizes.length > 0 ? Math.round(sizes.reduce((sum, v) => sum + v, 0) / sizes.length) : 0;

  return {
    totalCards: WARGA_KURIOZ_CARDS.length,
    assetsReadyCount,
    maxAssetBudgetBytes: WARGA_ASSET_MAX_BYTES,
    sizeStats: { minBytes, avgBytes, maxBytes },
    items,
  };
}

export async function regenerateAdminWargaCardAsset(
  cardId: WargaCardId,
  mode: 'ai' | 'vector' = 'ai'
): Promise<{ ok: boolean; asset?: WargaAssetInfo; cardName?: string; error?: string }> {
  const def = WARGA_CARD_BY_ID[cardId];
  if (!def) {
    return { ok: false, error: 'Karakter Warga Kurioz tidak ditemukan.' };
  }
  const asset =
    mode === 'vector'
      ? await generateWargaVectorAsset(cardId)
      : await generateWargaAiAsset(cardId);
  return {
    ok: true,
    asset,
    cardName: def.name,
  };
}

/**
 * Admin WhatsApp manual test helper: given a user's public shareCode,
 * returns privacy-safe data to render their 12-card Warga Kurioz Koleksi image (1080x1350)
 * and most recent answered poll aggregate result. Never exposes name, choice, email, or demographics.
 */
export interface AdminKoleksiSharePreview {
  ok: boolean;
  error?: string;
  shareCode?: string;
  ownedCount?: number;
  totalCards?: number;
  cards?: Array<{
    id: WargaCardId;
    name: string;
    categoryLabel: string;
    bgColor: string;
    goldBgColor: string;
    assetUrl: string;
    tier: WargaCardTier;
  }>;
  recentPoll?: {
    pollId: string;
    slug: string;
    title: string;
    category: string;
    totalVotes: number;
    showPercentages: boolean;
    newParticipants: number;
    options: Array<{
      id: string;
      label: string;
      count: number;
      percentage: number;
    }>;
  } | null;
}

export async function getAdminKoleksiPreviewByShareCode(
  rawShareCode: string
): Promise<AdminKoleksiSharePreview> {
  await ensureDebateDbLoaded();
  const resolved = findReaderByShareCode(rawShareCode);
  if (!resolved) {
    return { ok: false, error: 'Kode berbagi (share code) tidak ditemukan.' };
  }

  const koleksi = await getReaderKoleksi({
    anonymousId: resolved.ownerAnonymousId,
    userId: resolved.ownerUserId,
  });

  const valoCard = koleksi.cards.find((c) => c.id === 'valo');
  const latestPoll = valoCard?.answeredPolls[0] ?? null;

  let recentPoll: NonNullable<AdminKoleksiSharePreview['recentPoll']> | null = null;
  if (latestPoll) {
    recentPoll = {
      pollId: latestPoll.pollId,
      slug: latestPoll.slug,
      title: latestPoll.title,
      category: latestPoll.category,
      totalVotes: latestPoll.totalVotes,
      showPercentages: latestPoll.showPercentages,
      newParticipants: latestPoll.newParticipants,
      options: latestPoll.options,
    };
  }

  return {
    ok: true,
    shareCode: resolved.profile.shareCode ?? undefined,
    ownedCount: koleksi.ownedCount,
    totalCards: koleksi.totalCards,
    cards: koleksi.cards.map((c) => ({
      id: c.id,
      name: c.name,
      categoryLabel: c.categoryLabel,
      bgColor: c.bgColor,
      goldBgColor: c.goldBgColor,
      assetUrl: c.assetUrl,
      tier: c.tier,
    })),
    recentPoll,
  };
}

const UAT_REVISIONS_V5_KEY = 'kurioz_debate_uat_revisions_v5';

const TRUNCATED_OPTION_RESTORE_RULES: Array<{ match: RegExp; restored: string }> = [
  { match: /^tetap mati,\s*cukup pakai\b/i, restored: 'Tetap mati, cukup pakai suara' },
  { match: /^tanya dulu,\s*["“]?masih ada\b/i, restored: 'Tanya dulu, "Masih ada yang mau?"' },
  { match: /^tunggu sampai ada yang\b/i, restored: 'Tunggu sampai ada yang ambil dulu' },
  { match: /^relakan,\s*walau sebenarnya\b/i, restored: 'Relakan, walau sebenarnya pengin' },
  { match: /^belum bisa memilih tanpa\b/i, restored: 'Belum bisa memilih tanpa tahu harganya' },
  { match: /^0 kali,\s*meski sempat\b/i, restored: '0 kali, meski sempat kepikiran' },
  { match: /^pisah ke rekening atau$/i, restored: 'Pisah ke rekening atau kantong khusus' },
  { match: /^langsung beliin emas\s*\/?$/i, restored: 'Langsung beliin emas / investasi' },
  { match: /^sudah pindah ke$/i, restored: 'Sudah pindah ke rekening/kantong khusus' },
  { match: /^sudah jadi emas\s*\/\s*produk$/i, restored: 'Sudah jadi emas / produk investasi' },
  { match: /^habis kepakai\s*\/\s*belum$/i, restored: 'Habis kepakai / belum sempat nyisihin' },
  { match: /^model yang lagi tren dan$/i, restored: 'Model yang lagi tren dan stylish' },
  { match: /^pakaian polos\s*\/\s*dasar yang$/i, restored: 'Pakaian polos / dasar yang awet' },
  { match: /^pakaian model kekinian\s*\/?$/i, restored: 'Pakaian model kekinian / lagi tren' },
  { match: /^lupa\s*\/\s*sudah lama nggak$/i, restored: 'Lupa / sudah lama nggak beli baju' },
  { match: /^rapi,\s*cuma ada barang yang$/i, restored: 'Rapi, cuma ada barang yang dipakai' },
  { match: /^penuh barang,\s*tapi tahu$/i, restored: 'Penuh barang, tapi tahu letaknya' },
  { match: /^ngebut malam sebelum$/i, restored: 'Ngebut malam sebelum berangkat' },
  { match: /^langsung cas pas menyentuh$/i, restored: 'Langsung cas pas menyentuh 20%' },
  { match: /^biarin aja selama masih$/i, restored: 'Biarin aja selama masih bisa dibuka' },
  { match: /^sama aja,\s*yang penting$/i, restored: 'Sama aja, yang penting totalnya turun' },
  { match: /^nggak pakai voucher sama$/i, restored: 'Nggak pakai voucher sama sekali' },
];

const STATIC_ADMIN_COVER_REMAP: Array<{
  titlePattern: RegExp;
  brokenUrlPattern?: RegExp;
  staticUrl: string;
  alt: string;
}> = [
  {
    titlePattern: /kamera saat rapat online/i,
    brokenUrlPattern: /cover-1795874237500-f5eb159b\.webp/i,
    staticUrl: '/uploads/poll-covers/kamera-rapat-online.webp',
    alt: 'Laptop terbuka untuk rapat online di meja kerja rumah dengan pencahayaan hangat dan cangkir kopi',
  },
  {
    titlePattern: /gorengan terakhir di meja/i,
    brokenUrlPattern: /cover-1795873138072-9372cffe\.webp/i,
    staticUrl: '/uploads/poll-covers/gorengan-terakhir.webp',
    alt: 'Satu potong gorengan terakhir tersisa di atas piring dengan cabai rawit di meja santai',
  },
  {
    titlePattern: /sambal di piring/i,
    brokenUrlPattern: /cover-1795873246339-74742153\.webp/i,
    staticUrl: '/uploads/poll-covers/sambal-di-piring.webp',
    alt: 'Sepiring hidangan makan khas Indonesia lengkap dengan sambal merah segar di pinggir piring',
  },
  {
    titlePattern: /seberapa penting barang tiba besok/i,
    brokenUrlPattern: /cover-1795873435094-a294b4a6\.webp/i,
    staticUrl: '/uploads/poll-covers/pengiriman-besok.webp',
    alt: 'Paket kardus pengiriman cepat diletakkan di dekat pintu rumah Indonesia pada pagi hari',
  },
  {
    titlePattern: /ongkir cepat terakhir kali dipakai kapan/i,
    brokenUrlPattern: /cover-1795874014373-01d30126\.webp/i,
    staticUrl: '/uploads/poll-covers/ongkir-cepat.webp',
    alt: 'Kotak paket belanja online baru tiba di teras pintu rumah Indonesia di pagi hari',
  },
];

/**
 * Idempotent startup migration for UAT 5 Dec 2026 revisions (R1, R2, R3, R9, R10, R11, R12, test vote cleanup).
 * Preserves existing card.updatedAt timestamps so /sitemap.xml lastmod stays accurate (R14).
 */
export async function runUatRevisionsMigrationV5(): Promise<{
  skipped: boolean;
  updatedCards: number;
  removedTestVotes: number;
  removedQaCards: number;
}> {
  await ensureDebateDbLoaded();

  const alreadyDone = await getAdminKvSetting<{ done?: boolean } | null>(UAT_REVISIONS_V5_KEY, null);
  if (alreadyDone?.done) {
    return { skipped: true, updatedCards: 0, removedTestVotes: 0, removedQaCards: 0 };
  }

  // Build seed lookup maps for K01..K40
  const seedById = new Map<
    string,
    {
      title: string;
      category: string;
      options: Array<{ id: string; label: string }>;
      coverImageAlt: string;
    }
  >();
  const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
  for (const s of INITIAL_K01_K20_POLL_SEEDS) {
    seedById.set(`poll-${s.code.toLowerCase()}`, {
      title: s.payload.title,
      category: s.payload.category,
      options: s.payload.options.map((o, idx) => ({
        id: o.id || OPTION_LETTERS[idx] || String(idx),
        label: o.label,
      })),
      coverImageAlt: s.payload.coverImageAlt || '',
    });
  }
  for (const s of BATCH_K21_K40_POLL_SEEDS) {
    seedById.set(`poll-${s.code.toLowerCase()}`, {
      title: s.payload.title,
      category: s.payload.category,
      options: s.payload.options.map((o, idx) => ({
        id: o.id || OPTION_LETTERS[idx] || String(idx),
        label: o.label,
      })),
      coverImageAlt: s.payload.coverImageAlt || '',
    });
  }

  // Persist the 5 permanent admin cover WebPs into PostgreSQL media store too (R2)
  const coversDir = path.resolve(process.cwd(), 'public', 'uploads', 'poll-covers');
  for (const entry of STATIC_ADMIN_COVER_REMAP) {
    const fileName = path.basename(entry.staticUrl);
    const absPath = path.resolve(coversDir, fileName);
    if (absPath.startsWith(coversDir + path.sep) && fs.existsSync(absPath)) {
      try {
        const buf = fs.readFileSync(absPath);
        await saveMediaAsset(entry.staticUrl, 'image/webp', buf);
      } catch {
        // Non-fatal
      }
    }
  }

  let updatedCards = 0;
  let dbDirty = false;

  // R9 & R10: Normalize settings email domain & merged categories
  const prevEmail = memoryDb.settings.brandContactEmail;
  if (prevEmail.toLowerCase() === 'brand@kurioz.co.id') {
    memoryDb.settings.brandContactEmail = 'brand@kurioz.id';
    dbDirty = true;
  }
  const normalizedSettingsCategories = Array.from(
    new Set(memoryDb.settings.categories.map((c) => normalizeDebateCategory(c)).filter(Boolean))
  );
  if (JSON.stringify(normalizedSettingsCategories) !== JSON.stringify(memoryDb.settings.categories)) {
    memoryDb.settings.categories = normalizedSettingsCategories;
    dbDirty = true;
  }

  // Remove leftover dev QA verification cards if present
  const leftoverQaCardIds = new Set([
    'poll-39402111-42c',
    'poll-4924be80-f87',
    'poll-ff2d1550-310',
    'poll-038e4697-ca4',
  ]);
  const beforeCardCount = memoryDb.cards.length;
  memoryDb.cards = memoryDb.cards.filter((c) => !leftoverQaCardIds.has(c.id));
  const removedQaCards = beforeCardCount - memoryDb.cards.length;
  if (removedQaCards > 0) {
    dbDirty = true;
  }

  for (const card of memoryDb.cards) {
    let changed = false;
    const seed = seedById.get(card.id);

    // R10: Migrate category Uang -> Keuangan, Brand -> Gaya Hidup
    const nextCategory = normalizeDebateCategory(seed?.category || card.category);
    if (card.category !== nextCategory) {
      card.category = nextCategory;
      changed = true;
    }

    // R11: Fix "Jujur, Minggu ini sempat hitung uang jajan nggak?"
    if (card.id === 'poll-k14' || /jujur,\s*Minggu ini sempat hitung uang jajan/i.test(card.title)) {
      const fixedTitle = 'Jujur, minggu ini sempat hitung uang jajan nggak?';
      if (card.title !== fixedTitle) {
        card.title = fixedTitle;
        if (Array.isArray(card.slides) && card.slides[0]?.type === 'cover') {
          card.slides[0] = { ...card.slides[0], heading: fixedTitle };
        }
        changed = true;
      }
    }

    // R1: Restore truncated option labels (seed exact match + 4 admin/AI polls)
    if (Array.isArray(card.options)) {
      const nextOptions = card.options.map((opt) => {
        if (seed) {
          const seedOpt = seed.options.find((so) => so.id === opt.id);
          if (seedOpt && seedOpt.label && opt.label !== seedOpt.label) {
            changed = true;
            return { ...opt, label: seedOpt.label };
          }
        }
        for (const rule of TRUNCATED_OPTION_RESTORE_RULES) {
          if (rule.match.test(opt.label.trim()) && opt.label !== rule.restored) {
            changed = true;
            return { ...opt, label: rule.restored };
          }
        }
        return opt;
      });
      card.options = nextOptions;
    }

    // R2: Remap broken /uploads/poll-covers/cover-*.webp URLs for the 5 admin/AI polls
    const adminCoverEntry = STATIC_ADMIN_COVER_REMAP.find(
      (entry) =>
        entry.titlePattern.test(card.title) ||
        (entry.brokenUrlPattern && card.coverImageUrl && entry.brokenUrlPattern.test(card.coverImageUrl))
    );
    if (adminCoverEntry) {
      const currentCover = String(card.coverImageUrl || '').trim();
      const needsRemap =
        !currentCover ||
        (adminCoverEntry.brokenUrlPattern && adminCoverEntry.brokenUrlPattern.test(currentCover)) ||
        (currentCover.startsWith('/uploads/poll-covers/') &&
          !fs.existsSync(path.resolve(coversDir, path.basename(currentCover))));
      if (needsRemap && currentCover !== adminCoverEntry.staticUrl) {
        card.coverImageUrl = adminCoverEntry.staticUrl;
        card.coverNeedsPhoto = false;
        card.coverPhotoStatus = 'ready';
        card.coverPhotoError = null;
        changed = true;
      }
    }

    // R3: Strip temporary vertexaisearch.cloud.google.com redirect URLs everywhere
    if (card.research && Array.isArray(card.research.fakta)) {
      const nextFakta = card.research.fakta.map((f) => {
        if (isTemporaryGroundingUrl(f.url)) {
          changed = true;
          return { ...f, url: '' };
        }
        return f;
      });
      card.research = { ...card.research, fakta: nextFakta };
    }
    if (Array.isArray(card.slides)) {
      card.slides = card.slides.map((s) => {
        if (!Array.isArray(s.sources)) return s;
        let slideSrcChanged = false;
        const nextSources = s.sources.map((src) => {
          if (isTemporaryGroundingUrl(src.url)) {
            slideSrcChanged = true;
            changed = true;
            return { ...src, url: '' };
          }
          return src;
        });
        return slideSrcChanged ? { ...s, sources: nextSources } : s;
      });
    }

    // R12: Backfill coverImageAlt for all polls missing alt text
    if (!String(card.coverImageAlt || '').trim()) {
      const alt =
        seed?.coverImageAlt ||
        adminCoverEntry?.alt ||
        `Ilustrasi foto untuk polling ${card.title.replace(/\?+$/, '')}`;
      card.coverImageAlt = alt;
      changed = true;
    }

    if (changed) {
      updatedCards += 1;
      dbDirty = true;
    }
  }

  // Catatan tambahan: Remove 4 UAT test votes from 5 Dec 2026 WIB on k25, k11, k29, k12
  // + any leftover qa-verify-* votes or votes belonging to removed QA cards.
  const uatTargetCards = new Set(['poll-k25', 'poll-k11', 'poll-k29', 'poll-k12']);
  const uatDayStartMs = Date.parse('2026-12-04T17:00:00.000Z'); // 2026-12-05 00:00:00 WIB
  const uatDayEndMs = Date.parse('2026-12-05T17:00:00.000Z'); // 2026-12-06 00:00:00 WIB

  const beforeVoteCount = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (leftoverQaCardIds.has(v.cardId)) return false;
    if (String(v.anonymousId || '').startsWith('qa-verify-')) return false;
    if (uatTargetCards.has(v.cardId)) {
      const ts = Date.parse(v.timestamp || '');
      if (Number.isFinite(ts) && ts >= uatDayStartMs && ts < uatDayEndMs) {
        return false;
      }
    }
    return true;
  });
  const removedTestVotes = beforeVoteCount - memoryDb.votes.length;
  if (removedTestVotes > 0) {
    dbDirty = true;
  }

  if (dbDirty) {
    await persistImmediately();
  }

  await saveAdminKvSetting(UAT_REVISIONS_V5_KEY, {
    done: true,
    ranAt: new Date().toISOString(),
    updatedCards,
    removedTestVotes,
    removedQaCards,
  });

  return { skipped: false, updatedCards, removedTestVotes, removedQaCards };
}

const UAT_REVISIONS_V6_KEY = 'kurioz_debate_uat_revisions_v6';

/**
 * Idempotent follow-up UAT revisions migration (5 Des 2026):
 * - B2: Strip bare homepage-only source URLs (katadata.co.id/, ojk.go.id/, goodstats.id/, etc.)
 *   so sources without real article URLs render cleanly as plain text without misleading links.
 * - B4: Remove 3 UAT test votes cast on 5 Dec 2026 WIB on poll-k22 (nasi padang),
 *   poll-k23 (kado nikahan), and poll-k09 (film asing).
 */
export async function runUatRevisionsMigrationV6(force = false): Promise<{
  skipped: boolean;
  cleanedHomepageUrlCards: number;
  removedTestVotes: number;
}> {
  await ensureDebateDbLoaded();
  if (!force) {
    const marker = await getAdminKvSetting<{ done?: boolean } | null>(UAT_REVISIONS_V6_KEY, null);
    if (marker?.done) {
      return { skipped: true, cleanedHomepageUrlCards: 0, removedTestVotes: 0 };
    }
  }

  let cleanedHomepageUrlCards = 0;
  let dbDirty = false;

  for (const card of memoryDb.cards) {
    let changed = false;

    if (card.research && Array.isArray(card.research.fakta)) {
      const nextFakta = card.research.fakta.map((f) => {
        if (f.url && isHomepageOnlyUrl(f.url)) {
          changed = true;
          return { ...f, url: '' };
        }
        return f;
      });
      if (changed) {
        card.research = { ...card.research, fakta: nextFakta };
      }
    }

    if (Array.isArray(card.slides)) {
      card.slides = card.slides.map((s) => {
        if (!Array.isArray(s.sources)) return s;
        let slideSrcChanged = false;
        const nextSources = s.sources.map((src) => {
          if (src.url && isHomepageOnlyUrl(src.url)) {
            slideSrcChanged = true;
            changed = true;
            return { ...src, url: '' };
          }
          return src;
        });
        return slideSrcChanged ? { ...s, sources: nextSources } : s;
      });
    }

    if (changed) {
      cleanedHomepageUrlCards += 1;
      dbDirty = true;
    }
  }

  // B4: Remove UAT test votes from 5 Dec 2026 (WIB & UTC window) on k22, k23, and k09
  const b4TargetCards = new Set(['poll-k22', 'poll-k23', 'poll-k09']);
  const uatDayStartMs = Date.parse('2026-12-04T17:00:00.000Z'); // 2026-12-05 00:00:00 WIB
  const uatDayEndMs = Date.parse('2026-12-06T00:00:00.000Z'); // 2026-12-06 00:00:00 UTC (07:00 WIB)

  const beforeVoteCount = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (b4TargetCards.has(v.cardId)) {
      const ts = Date.parse(v.timestamp || '');
      if (Number.isFinite(ts) && ts >= uatDayStartMs && ts < uatDayEndMs) {
        return false;
      }
    }
    return true;
  });
  const removedTestVotes = beforeVoteCount - memoryDb.votes.length;
  if (removedTestVotes > 0) {
    dbDirty = true;
  }

  if (dbDirty) {
    await persistImmediately();
  }

  await saveAdminKvSetting(UAT_REVISIONS_V6_KEY, {
    done: true,
    ranAt: new Date().toISOString(),
    cleanedHomepageUrlCards,
    removedTestVotes,
  });

  return { skipped: false, cleanedHomepageUrlCards, removedTestVotes };
}

const UAT_REVISIONS_V7_KEY = 'kurioz_debate_uat_revisions_v7';

/**
 * Idempotent follow-up cleanup migration (5 Des 2026):
 * - Removes test vote(s) cast on 5 Dec 2026 (WIB & UTC window) on poll-k30 ("Nonton serial baru").
 */
export async function runUatRevisionsMigrationV7(force = false): Promise<{
  skipped: boolean;
  removedTestVotes: number;
}> {
  await ensureDebateDbLoaded();
  if (!force) {
    const marker = await getAdminKvSetting<{ done?: boolean } | null>(UAT_REVISIONS_V7_KEY, null);
    if (marker?.done) {
      return { skipped: true, removedTestVotes: 0 };
    }
  }

  const uatDayStartMs = Date.parse('2026-12-04T17:00:00.000Z'); // 2026-12-05 00:00:00 WIB
  const uatDayEndMs = Date.parse('2026-12-06T00:00:00.000Z'); // 2026-12-06 00:00:00 UTC

  const beforeVoteCount = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (v.cardId === 'poll-k30') {
      const ts = Date.parse(v.timestamp || '');
      if (Number.isFinite(ts) && ts >= uatDayStartMs && ts < uatDayEndMs) {
        return false;
      }
    }
    return true;
  });
  const removedTestVotes = beforeVoteCount - memoryDb.votes.length;

  if (removedTestVotes > 0) {
    await persistImmediately();
  }

  await saveAdminKvSetting(UAT_REVISIONS_V7_KEY, {
    done: true,
    ranAt: new Date().toISOString(),
    removedTestVotes,
  });

  return { skipped: false, removedTestVotes };
}

const UAT_REVISIONS_V8_KEY = 'kurioz_debate_uat_revisions_v8';

/**
 * Idempotent follow-up cleanup migration (5 Des 2026):
 * - Removes test vote(s) cast on 5 Dec 2026 (WIB & UTC window) by demo account
 *   (demo-reader-kurioz) on poll-k10 ("Nonton video panjang").
 */
export async function runUatRevisionsMigrationV8(force = false): Promise<{
  skipped: boolean;
  removedTestVotes: number;
}> {
  await ensureDebateDbLoaded();
  if (!force) {
    const marker = await getAdminKvSetting<{ done?: boolean } | null>(UAT_REVISIONS_V8_KEY, null);
    if (marker?.done) {
      return { skipped: true, removedTestVotes: 0 };
    }
  }

  const uatDayStartMs = Date.parse('2026-12-04T17:00:00.000Z'); // 2026-12-05 00:00:00 WIB
  const uatDayEndMs = Date.parse('2026-12-06T00:00:00.000Z'); // 2026-12-06 00:00:00 UTC

  const beforeVoteCount = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (v.cardId === 'poll-k10') {
      const ts = Date.parse(v.timestamp || '');
      const isDemoVoter =
        v.userId === 'demo-reader-kurioz' ||
        v.anonymousId === 'uid_demo-reader-kurioz';
      if (isDemoVoter && Number.isFinite(ts) && ts >= uatDayStartMs && ts < uatDayEndMs) {
        return false;
      }
    }
    return true;
  });
  const removedTestVotes = beforeVoteCount - memoryDb.votes.length;

  if (removedTestVotes > 0) {
    await persistImmediately();
  }

  await saveAdminKvSetting(UAT_REVISIONS_V8_KEY, {
    done: true,
    ranAt: new Date().toISOString(),
    removedTestVotes,
  });

  return { skipped: false, removedTestVotes };
}

const UAT_REVISIONS_V9_KEY = 'kurioz_debate_uat_revisions_v9';

/**
 * Idempotent follow-up cleanup migration (5 Des 2026, post-comment-test):
 * - Removes test vote(s) cast on 5 Dec 2026 (WIB & UTC window) by demo account
 *   (demo-reader-kurioz or its linked anonymousIds) on poll-k10 ("Nonton video panjang").
 */
export async function runUatRevisionsMigrationV9(force = false): Promise<{
  skipped: boolean;
  removedTestVotes: number;
}> {
  await ensureDebateDbLoaded();
  if (!force) {
    const marker = await getAdminKvSetting<{ done?: boolean } | null>(UAT_REVISIONS_V9_KEY, null);
    if (marker?.done) {
      return { skipped: true, removedTestVotes: 0 };
    }
  }

  const uatDayStartMs = Date.parse('2026-12-04T17:00:00.000Z'); // 2026-12-05 00:00:00 WIB
  const uatDayEndMs = Date.parse('2026-12-06T00:00:00.000Z'); // 2026-12-06 00:00:00 UTC

  const demoLinkedAnons = new Set<string>(['uid_demo-reader-kurioz']);
  const demoProfile = findReaderProfile(null, 'demo-reader-kurioz');
  if (demoProfile) {
    for (const anon of demoProfile.anonymousIds || []) {
      if (anon) demoLinkedAnons.add(anon);
    }
  }

  const beforeVoteCount = memoryDb.votes.length;
  memoryDb.votes = memoryDb.votes.filter((v) => {
    if (v.cardId === 'poll-k10') {
      const ts = Date.parse(v.timestamp || '');
      const isDemoVoter =
        v.userId === 'demo-reader-kurioz' || demoLinkedAnons.has(v.anonymousId);
      if (isDemoVoter && Number.isFinite(ts) && ts >= uatDayStartMs && ts < uatDayEndMs) {
        return false;
      }
    }
    return true;
  });
  const removedTestVotes = beforeVoteCount - memoryDb.votes.length;

  if (removedTestVotes > 0) {
    await persistImmediately();
  }

  await saveAdminKvSetting(UAT_REVISIONS_V9_KEY, {
    done: true,
    ranAt: new Date().toISOString(),
    removedTestVotes,
  });

  return { skipped: false, removedTestVotes };
}







