import fs from 'fs';
import path from 'path';
import { getAdminKvSetting, saveAdminKvSetting } from './db.ts';

import {
  MEMBERSHIP_LEVELS,
  type MembershipLevelId,
} from '../lib/pointsSystem.ts';

export const ANALYTICS_EVENT_NAMES = [
  'card_impression',
  'carousel_slide_viewed',
  'vote_cast',
  'result_viewed',
  'share_opened',
  'share_completed',
  'comment_sheet_opened',
  'comment_posted',
  'app_open',
  'points_earned',
  'level_up',
  'shop_purchase',
  'topic_suggested',
  'panel_opt_in',
  'first_card_seen',
  'first_vote',
  'category_chip_tap',
  'search_query',
  'search_no_result',
  'suggestion_submitted',
  'suggestion_status_changed',
  'feed_source',
  'more_like_this',
  'less_of_this',
  'welcome_shown',
  'welcome_start',
  'welcome_skip',
  'hint_shown',
  'auto_advance_done',
  'auto_advance_cancelled',
  'next_button_tap',
  'vote_n',
  'results_seen',
  'kenalan_shown',
  'kenalan_dismissed',
  'followup_shown',
  'session_end_after_vote_n',
  'splash_duration_ms',
  'intro_shown',
  'intro_start',
  'intro_skip',
  'intro_time_on_screen_ms',
  'brand_contact_click',
  'brand_page_view',
  'brand_cta_click',
  'brand_brief_submit',
  'brand_waitlist_submit',
  'brand_sample_report_view',
  'poll_viewed',
  'vote_saved',
  'share_tap',
  'share_visit',
  'sticker_earned',
  'claim_toast_shown',
  'koleksi_opened',
  'sticker_tapped',
  'koleksi_next_poll_tap',
  'koleksi_shared',
  'entry_src',
  'card_progress',
  'card_unlocked',
  'card_sheet_opened',
  'card_poll_result_opened',
  'card_next_poll_tap',
] as const;

export type DebateAnalyticsEventName = (typeof ANALYTICS_EVENT_NAMES)[number];

export type AnalyticsEntryPath = 'beranda' | 'share_link';

export interface DebateAnalyticsEventRecord {
  event: DebateAnalyticsEventName;
  actorKey: string; // uid:<uid> or anon:<anonymousId>
  cardId: string | null;
  slideNumber: number | null;
  action?: string | null;
  meta?: Record<string, string | number | boolean>;
  entryPath?: AnalyticsEntryPath;
  entrySource?: string | null;
  sessionId?: string | null;
  isAdminOrTest?: boolean;
  fromRefPoll?: boolean;
  timestamp: string;
  dateKeyWib: string; // YYYY-MM-DD in WIB
}

interface ActorActivityProfile {
  firstSeenDateWib: string;
  activeDatesWib: string[];
  isAdminOrTest?: boolean;
}

interface PersistedAnalyticsDatabase {
  events: DebateAnalyticsEventRecord[];
  actors: Record<string, ActorActivityProfile>;
  frontCardReleaseAt?: string;
  autoAdvanceReleaseAt?: string;
  koleksiReleaseAt?: string;
}

export interface WeeklyRetentionCohort {
  weekStartWib: string; // Monday YYYY-MM-DD
  weekLabel: string; // e.g. "24 Nov – 30 Nov"
  cohortSize: number;
  d1Eligible: number;
  d1Retained: number;
  d1RatePct: number | null;
  d7Eligible: number;
  d7Retained: number;
  d7RatePct: number | null;
}

export interface PerCardAnalyticsMetrics {
  cardId: string;
  impressions: number;
  slideViews: number;
  votes: number;
  resultViews: number;
  shareOpened: number;
  shareCompleted: number;
  commentSheetOpened: number;
  commentPosted: number;
  voteRatePct: number;
  shareRatePct: number;
}

export interface SwipeVsTapAnalyticsSummary {
  swipeCount: number;
  tapCount: number;
  totalTwoOptionVotes: number;
  swipePct: number;
  tapPct: number;
}

export interface FirstCardReleaseComparisonSummary {
  releaseDateWib: string;
  beforeImpressions: number;
  beforeVotes: number;
  beforeVoteRatePct: number | null;
  afterFirstCardSeen: number;
  afterFirstVotes: number;
  afterVoteRatePct: number | null;
  avgFirstVoteDelayMs: number | null;
}

export interface FeedSourcePerformanceRow {
  source: 'minat' | 'ramai' | 'eksplorasi' | 'wajib';
  label: string;
  impressions: number;
  votes: number;
  voteRatePct: number;
}

export interface SearchQueryStatRow {
  query: string;
  count: number;
  avgResults?: number;
}

export interface SuggestionWeeklyStatRow {
  weekKey: string;
  submitted: number;
  accepted: number;
  published: number;
  rejected: number;
  acceptRatePct: number;
}

export interface OnboardingAnalyticsSummary {
  welcomeShown: number;
  welcomeStart: number;
  welcomeSkip: number;
  welcomeStartRatePct: number | null;
  introShown: number;
  introStart: number;
  introSkip: number;
  introStartRatePct: number | null;
  medianIntroTimeOnScreenMs: number | null;
  medianSplashDurationMs: number | null;
  splashSamples: number;
  hintCounts: Record<string, number>;
  firstVoteSamples: number;
  firstVoteWithin30sCount: number;
  firstVoteWithin30sRatePct: number | null;
  avgAppOpenToFirstVoteMs: number | null;
  medianAppOpenToFirstVoteMs: number | null;
}

export interface AutoAdvanceAnalyticsSummary {
  releaseDateWib: string;
  autoAdvanceDone: number;
  autoAdvanceCancelled: number;
  nextButtonTap: number;
  cancelReasons: Record<string, number>;
  beforeSessionsCount: number;
  beforeTotalVotes: number;
  beforeVotesPerSession: number | null;
  afterSessionsCount: number;
  afterTotalVotes: number;
  afterVotesPerSession: number | null;
  votesPerSessionDeltaPct: number | null;
}

export interface VoteFunnelMetrics {
  vote1Actors: number;
  vote2Actors: number;
  vote3Actors: number;
  vote5Actors: number;
  pct1to2: number | null;
  pct2to3: number | null;
  pct3to5: number | null;
  pct1to5: number | null;
  resultsSeen: number;
  kenalanShown: number;
  kenalanDismissed: number;
  followupShown: number;
  sessionEndCount: number;
  sessionEndDistribution: Record<string, number>;
}

export interface EntryPathActivationRow {
  entryPath: 'beranda' | 'share_link' | 'overall';
  label: string;
  pollViewedVisitors: number;
  voteSavedVisitors: number;
  activationRatePct: number | null;
}

export interface VoterD7RetentionSummary {
  eligibleVoters: number;
  retainedVoters: number;
  ratePct: number | null;
  pendingWindowVoters: number;
}

export interface ShareMetricsSummary {
  shareTap: number;
  shareVisit: number;
  shareCompleted: number;
  visitPerTapPct: number | null;
}

export interface EntrySrcExperimentRow {
  src: 'wa_koleksi' | 'wa_hasil';
  label: string;
  sessionsOpened: number;
  answeredNewPollCount: number;
  answeredNewPollRatePct: number | null;
}

export interface KoleksiExperimentMetrics {
  releaseDateWib: string;
  returningFirstTimeVotersCount: number;
  returningFirstTimeVotersTappedStickerCount: number;
  returningVoterStickerTapRatePct: number | null;
  stickerTappersD7Eligible: number;
  stickerTappersD7Retained: number;
  stickerTappersD7RatePct: number | null;
  stickerTappersD7NewPollCount: number;
  stickerTappersD7NewPollRatePct: number | null;
  nonTappersD7Eligible: number;
  nonTappersD7Retained: number;
  nonTappersD7RatePct: number | null;
  nonTappersD7NewPollCount: number;
  nonTappersD7NewPollRatePct: number | null;
  medianTimeToVoteMsBefore: number | null;
  medianTimeToVoteMsAfter: number | null;
  timeToVoteSamplesBefore: number;
  timeToVoteSamplesAfter: number;
  twoOptionFirstPickRateBeforePct: number | null;
  twoOptionFirstPickRateAfterPct: number | null;
  twoOptionVotesBefore: number;
  twoOptionVotesAfter: number;
  entrySrcComparison: EntrySrcExperimentRow[];
  // Koleksi V2 (Warga Kurioz) monitored metrics
  timeToVoteDropPct: number | null;
  timeToVoteDropAlert: boolean;
  avgCategoriesPerVoterBefore: number | null;
  avgCategoriesPerVoterAfter: number | null;
  categoryBreadthVotersBefore: number;
  categoryBreadthVotersAfter: number;
  cardOwnersD7Eligible: number;
  cardOwnersD7Retained: number;
  cardOwnersD7NewPollCount: number;
  cardOwnersD7NewPollRatePct: number | null;
  nonCardOwnersD7Eligible: number;
  nonCardOwnersD7Retained: number;
  nonCardOwnersD7NewPollCount: number;
  nonCardOwnersD7NewPollRatePct: number | null;
  cardUnlockCounts: Record<string, { regular: number; gold: number }>;
  eventTotals: {
    stickerEarned: number;
    claimToastShown: number;
    koleksiOpened: number;
    stickerTapped: number;
    koleksiNextPollTap: number;
    koleksiShared: number;
    entrySrc: number;
    cardProgress: number;
    cardUnlocked: number;
    cardSheetOpened: number;
    cardPollResultOpened: number;
    cardNextPollTap: number;
  };
}

export interface DebateAnalyticsSummary60d {
  windowDays: number;
  eventCounts: Record<DebateAnalyticsEventName, number>;
  uniqueActors60d: number;
  overallVoteRatePct: number;
  overallShareRatePct: number;
  voterOpenedCommentsCount: number;
  totalVotersCount: number;
  voterCommentOpenRatePct: number;
  weeklyRetention: WeeklyRetentionCohort[];
  perCard: Record<string, PerCardAnalyticsMetrics>;
  swipeVsTap: SwipeVsTapAnalyticsSummary;
  firstCardReleaseComparison: FirstCardReleaseComparisonSummary;
  feedSourcePerformance: FeedSourcePerformanceRow[];
  topSearchQueries: SearchQueryStatRow[];
  topNoResultSearchQueries: SearchQueryStatRow[];
  suggestionWeeklyStats?: SuggestionWeeklyStatRow[];
  onboardingMetrics: OnboardingAnalyticsSummary;
  autoAdvanceMetrics: AutoAdvanceAnalyticsSummary;
  voteFunnelMetrics: VoteFunnelMetrics;
  activationByEntryPath: EntryPathActivationRow[];
  voterD7Retention: VoterD7RetentionSummary;
  shareMetrics: ShareMetricsSummary;
  koleksiMetrics: KoleksiExperimentMetrics;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'kurioz-debate-analytics.json');
const KV_ANALYTICS_KEY = 'kurioz_debate_analytics_v1';
const MAX_STORED_EVENTS = 60_000;
const RETENTION_WINDOW_DAYS = 60;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

let loaded = false;
let loadPromise: Promise<void> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const analyticsDb: PersistedAnalyticsDatabase = {
  events: [],
  actors: {},
};

export function getWibDateKey(ms = Date.now()): string {
  const d = new Date(ms + WIB_OFFSET_MS);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKeyUtcMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  if (!y || !m || !d) return 0;
  return Date.UTC(y, m - 1, d);
}

function addDaysToDateKey(dateKey: string, days: number): string {
  const ms = parseDateKeyUtcMs(dateKey) + days * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayDateKey(dateKey: string): string {
  const ms = parseDateKeyUtcMs(dateKey);
  const d = new Date(ms);
  const dayOfWeek = d.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDaysToDateKey(dateKey, diffToMonday);
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatShortDateId(dateKey: string): string {
  const [, m, d] = dateKey.split('-').map((n) => Number(n));
  if (!m || !d) return dateKey;
  return `${d} ${SHORT_MONTHS_ID[m - 1] || ''}`.trim();
}

export async function ensureAnalyticsDbLoaded(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const fromKv = await getAdminKvSetting<Partial<PersistedAnalyticsDatabase> | null>(
        KV_ANALYTICS_KEY,
        null
      );
      if (fromKv && typeof fromKv === 'object') {
        analyticsDb.events = Array.isArray(fromKv.events) ? fromKv.events : [];
        analyticsDb.actors =
          fromKv.actors && typeof fromKv.actors === 'object' ? fromKv.actors : {};
        analyticsDb.frontCardReleaseAt =
          typeof fromKv.frontCardReleaseAt === 'string' && fromKv.frontCardReleaseAt
            ? fromKv.frontCardReleaseAt
            : new Date().toISOString();
        analyticsDb.autoAdvanceReleaseAt =
          typeof fromKv.autoAdvanceReleaseAt === 'string' && fromKv.autoAdvanceReleaseAt
            ? fromKv.autoAdvanceReleaseAt
            : new Date().toISOString();
        analyticsDb.koleksiReleaseAt =
          typeof fromKv.koleksiReleaseAt === 'string' && fromKv.koleksiReleaseAt
            ? fromKv.koleksiReleaseAt
            : new Date().toISOString();
        loaded = true;
        return;
      }
    } catch (err) {
      console.warn('[DebateAnalyticsStore] KV load failed, trying disk mirror:', err);
    }

    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedAnalyticsDatabase>;
        analyticsDb.events = Array.isArray(parsed.events) ? parsed.events : [];
        analyticsDb.actors =
          parsed.actors && typeof parsed.actors === 'object' ? parsed.actors : {};
        analyticsDb.frontCardReleaseAt =
          typeof parsed.frontCardReleaseAt === 'string' && parsed.frontCardReleaseAt
            ? parsed.frontCardReleaseAt
            : new Date().toISOString();
        analyticsDb.autoAdvanceReleaseAt =
          typeof parsed.autoAdvanceReleaseAt === 'string' && parsed.autoAdvanceReleaseAt
            ? parsed.autoAdvanceReleaseAt
            : new Date().toISOString();
        analyticsDb.koleksiReleaseAt =
          typeof parsed.koleksiReleaseAt === 'string' && parsed.koleksiReleaseAt
            ? parsed.koleksiReleaseAt
            : new Date().toISOString();
      }
    } catch (err) {
      console.warn('[DebateAnalyticsStore] Disk load failed, starting fresh:', err);
    }

    if (!analyticsDb.frontCardReleaseAt) {
      analyticsDb.frontCardReleaseAt = new Date().toISOString();
    }
    if (!analyticsDb.autoAdvanceReleaseAt) {
      analyticsDb.autoAdvanceReleaseAt = new Date().toISOString();
    }
    if (!analyticsDb.koleksiReleaseAt) {
      analyticsDb.koleksiReleaseAt = new Date().toISOString();
    }
    loaded = true;
  })();

  return loadPromise;
}

function flushDiskSync(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(analyticsDb), 'utf8');
  } catch (err) {
    console.warn('[DebateAnalyticsStore] Disk write failed:', err);
  }
}

function schedulePersist(): void {
  flushDiskSync();
  if (persistTimer) return;
  persistTimer = setTimeout(async () => {
    persistTimer = null;
    try {
      await saveAdminKvSetting(KV_ANALYTICS_KEY, analyticsDb);
    } catch (err) {
      console.warn('[DebateAnalyticsStore] KV persist failed:', err);
    }
  }, 500);
}

export function isValidAnalyticsEventName(val: unknown): val is DebateAnalyticsEventName {
  return (
    typeof val === 'string' &&
    (ANALYTICS_EVENT_NAMES as readonly string[]).includes(val)
  );
}

const FORBIDDEN_ANALYTICS_META_KEY_RE =
  /^(choice|answer|votechoice|vote_choice|optionid|option_id|optionlabel|option_label|selectedoption|selectedlabel|teamname|team_name|name|fullname|displayname|nickname|email|workemail|age|agerange|age_range|province|provinsi|profession|profesi|gender|whatsapp|phone|tel|nik|address|alamat|ip|secret|devicesecret|device_secret|token|idtoken|id_token|password|cookie|authorization|apikey|api_key)$/i;

const DEDUPED_SESSION_EVENTS = new Set<DebateAnalyticsEventName>([
  'poll_viewed',
  'share_visit',
  'results_seen',
]);

const DEDUPED_ACTOR_CARD_EVENTS = new Set<DebateAnalyticsEventName>([
  'vote_saved',
  'sticker_earned',
  'claim_toast_shown',
]);

export function sanitizeAnalyticsMeta(
  rawMeta?: Record<string, string | number | boolean>
): Record<string, string | number | boolean> | undefined {
  if (!rawMeta || typeof rawMeta !== 'object') return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(rawMeta)) {
    const key = String(k || '').trim().slice(0, 40);
    if (!key || FORBIDDEN_ANALYTICS_META_KEY_RE.test(key)) continue;
    if (typeof v === 'string') {
      const s = v.trim().slice(0, 80);
      // Never leak email addresses or phone numbers in string values
      if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(s) || /\b(?:\+?62|08)\d{8,12}\b/.test(s)) {
        continue;
      }
      clean[key] = s;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[key] = Math.round(v * 100) / 100;
    } else if (typeof v === 'boolean') {
      clean[key] = v;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

export async function recordDebateAnalyticsEvent(params: {
  event: DebateAnalyticsEventName;
  actorKey: string;
  cardId?: string | null;
  slideNumber?: number | null;
  action?: string | null;
  meta?: Record<string, string | number | boolean>;
  entryPath?: AnalyticsEntryPath | null;
  entrySource?: string | null;
  sessionId?: string | null;
  isAdminOrTest?: boolean;
  fromRefPoll?: boolean;
  timestamp?: string;
}): Promise<boolean> {
  await ensureAnalyticsDbLoaded();
  const actorKey = String(params.actorKey || '').trim().slice(0, 128);
  if (!actorKey) return false;

  const ts = params.timestamp || new Date().toISOString();
  const tsMs = new Date(ts).getTime() || Date.now();
  const dateKeyWib = getWibDateKey(tsMs);
  const cleanCardId = params.cardId ? String(params.cardId).trim().slice(0, 120) : null;
  const cleanSessionId = params.sessionId
    ? String(params.sessionId).trim().slice(0, 64)
    : typeof params.meta?.sessionId === 'string'
      ? params.meta.sessionId.trim().slice(0, 64)
      : null;
  const cleanEntryPath: AnalyticsEntryPath | undefined =
    params.entryPath === 'share_link' || params.entryPath === 'beranda'
      ? params.entryPath
      : params.fromRefPoll || params.meta?.entryPath === 'share_link'
        ? 'share_link'
        : params.meta?.entryPath === 'beranda'
          ? 'beranda'
          : undefined;
  const cleanEntrySource =
    params.entrySource
      ? String(params.entrySource).trim().slice(0, 48)
      : typeof params.meta?.entrySource === 'string'
        ? params.meta.entrySource.trim().slice(0, 48)
        : null;

  // Deduplicate high-signal activation / sticker / view / share / entry_src events
  if (DEDUPED_ACTOR_CARD_EVENTS.has(params.event) && cleanCardId) {
    const alreadySaved = analyticsDb.events.some(
      (ev) => ev.event === params.event && ev.actorKey === actorKey && ev.cardId === cleanCardId
    );
    if (alreadySaved) return false;
  } else if (params.event === 'entry_src') {
    const srcVal =
      typeof params.meta?.src === 'string'
        ? params.meta.src.trim().slice(0, 48)
        : cleanEntrySource || '';
    const scopeKey = cleanSessionId || dateKeyWib;
    const alreadyLoggedSrc = analyticsDb.events.some(
      (ev) =>
        ev.event === 'entry_src' &&
        ev.actorKey === actorKey &&
        (ev.sessionId || ev.dateKeyWib) === scopeKey &&
        String(ev.meta?.src || ev.entrySource || '') === srcVal
    );
    if (alreadyLoggedSrc) return false;
  } else if (DEDUPED_SESSION_EVENTS.has(params.event) && cleanCardId) {
    const scopeKey = cleanSessionId || dateKeyWib;
    const alreadySeen = analyticsDb.events.some(
      (ev) =>
        ev.event === params.event &&
        ev.actorKey === actorKey &&
        ev.cardId === cleanCardId &&
        (ev.sessionId || ev.dateKeyWib) === scopeKey
    );
    if (alreadySeen) return false;
  }

  const sanitizedMeta = sanitizeAnalyticsMeta(params.meta);

  const rec: DebateAnalyticsEventRecord = {
    event: params.event,
    actorKey,
    cardId: cleanCardId,
    slideNumber:
      typeof params.slideNumber === 'number' && Number.isFinite(params.slideNumber)
        ? Math.max(1, Math.min(20, Math.round(params.slideNumber)))
        : null,
    ...(params.action ? { action: String(params.action).trim().slice(0, 64) } : {}),
    ...(sanitizedMeta ? { meta: sanitizedMeta } : {}),
    ...(cleanEntryPath ? { entryPath: cleanEntryPath } : {}),
    ...(cleanEntrySource ? { entrySource: cleanEntrySource } : {}),
    ...(cleanSessionId ? { sessionId: cleanSessionId } : {}),
    ...(params.isAdminOrTest ? { isAdminOrTest: true } : {}),
    ...(params.fromRefPoll ? { fromRefPoll: true } : {}),
    timestamp: ts,
    dateKeyWib,
  };

  analyticsDb.events.push(rec);

  // Prune events older than 90 days or above cap
  if (analyticsDb.events.length > MAX_STORED_EVENTS) {
    analyticsDb.events = analyticsDb.events.slice(-MAX_STORED_EVENTS);
  }

  // Track actor active dates for D1/D7 retention cohorts
  const existing = analyticsDb.actors[actorKey];
  if (!existing) {
    analyticsDb.actors[actorKey] = {
      firstSeenDateWib: dateKeyWib,
      activeDatesWib: [dateKeyWib],
      ...(params.isAdminOrTest ? { isAdminOrTest: true } : {}),
    };
  } else {
    if (dateKeyWib < existing.firstSeenDateWib) {
      existing.firstSeenDateWib = dateKeyWib;
    }
    if (!existing.activeDatesWib.includes(dateKeyWib)) {
      existing.activeDatesWib.push(dateKeyWib);
      existing.activeDatesWib.sort();
      if (existing.activeDatesWib.length > 120) {
        existing.activeDatesWib = existing.activeDatesWib.slice(-120);
      }
    }
    if (params.isAdminOrTest) {
      existing.isAdminOrTest = true;
    }
  }

  schedulePersist();
  return true;
}

export async function purgeAnalyticsEventsForTestCard(cardId: string): Promise<number> {
  await ensureAnalyticsDbLoaded();
  const before = analyticsDb.events.length;
  analyticsDb.events = analyticsDb.events.filter((ev) => ev.cardId !== cardId);
  const removed = before - analyticsDb.events.length;
  if (removed > 0) {
    schedulePersist();
  }
  return removed;
}

export async function computeDebateAnalyticsSummary60d(params: {
  excludeAdminOrTest?: boolean;
  excludeRefPoll?: boolean;
  excludedCardIds?: Set<string>;
  cardImpressionsFallback?: Record<string, number>;
  cardVotesFallback?: Record<string, number>;
  cardSharesFallback?: Record<string, number>;
  voterActorKeys?: Set<string>;
}): Promise<DebateAnalyticsSummary60d> {
  await ensureAnalyticsDbLoaded();

  const excludeAdminOrTest = params.excludeAdminOrTest ?? true;
  const excludeRefPoll = params.excludeRefPoll ?? false;
  const excludedCardIds = params.excludedCardIds;
  const todayWib = getWibDateKey(Date.now());
  const cutoffDateWib = addDaysToDateKey(todayWib, -(RETENTION_WINDOW_DAYS - 1));

  const eventCounts: Record<DebateAnalyticsEventName, number> = {
    card_impression: 0,
    carousel_slide_viewed: 0,
    vote_cast: 0,
    result_viewed: 0,
    share_opened: 0,
    share_completed: 0,
    comment_sheet_opened: 0,
    comment_posted: 0,
    app_open: 0,
    points_earned: 0,
    level_up: 0,
    shop_purchase: 0,
    topic_suggested: 0,
    panel_opt_in: 0,
    first_card_seen: 0,
    first_vote: 0,
    category_chip_tap: 0,
    search_query: 0,
    search_no_result: 0,
    suggestion_submitted: 0,
    suggestion_status_changed: 0,
    feed_source: 0,
    more_like_this: 0,
    less_of_this: 0,
    welcome_shown: 0,
    welcome_start: 0,
    welcome_skip: 0,
    hint_shown: 0,
    auto_advance_done: 0,
    auto_advance_cancelled: 0,
    next_button_tap: 0,
    vote_n: 0,
    results_seen: 0,
    kenalan_shown: 0,
    kenalan_dismissed: 0,
    followup_shown: 0,
    session_end_after_vote_n: 0,
    splash_duration_ms: 0,
    intro_shown: 0,
    intro_start: 0,
    intro_skip: 0,
    intro_time_on_screen_ms: 0,
    brand_contact_click: 0,
    brand_page_view: 0,
    brand_cta_click: 0,
    brand_brief_submit: 0,
    brand_waitlist_submit: 0,
    brand_sample_report_view: 0,
    poll_viewed: 0,
    vote_saved: 0,
    share_tap: 0,
    share_visit: 0,
    sticker_earned: 0,
    claim_toast_shown: 0,
    koleksi_opened: 0,
    sticker_tapped: 0,
    koleksi_next_poll_tap: 0,
    koleksi_shared: 0,
    entry_src: 0,
    card_progress: 0,
    card_unlocked: 0,
    card_sheet_opened: 0,
    card_poll_result_opened: 0,
    card_next_poll_tap: 0,
  };

  const perCardRaw = new Map<
    string,
    {
      impressions: number;
      slideViews: number;
      votes: number;
      resultViews: number;
      shareOpened: number;
      shareCompleted: number;
      commentSheetOpened: number;
      commentPosted: number;
    }
  >();

  const ensureCardBucket = (cardId: string) => {
    let b = perCardRaw.get(cardId);
    if (!b) {
      b = {
        impressions: 0,
        slideViews: 0,
        votes: 0,
        resultViews: 0,
        shareOpened: 0,
        shareCompleted: 0,
        commentSheetOpened: 0,
        commentPosted: 0,
      };
      perCardRaw.set(cardId, b);
    }
    return b;
  };

  const uniqueActors = new Set<string>();
  const commentOpenerActors = new Set<string>();
  const voterActorsFromEvents = new Set<string>();

  const releaseTs = analyticsDb.frontCardReleaseAt || new Date().toISOString();
  const releaseMs = Date.parse(releaseTs) || Date.now();
  const releaseDateWib = getWibDateKey(releaseMs);

  let swipeCount = 0;
  let tapCount = 0;
  let beforeImpressions = 0;
  let beforeVotes = 0;
  const afterSeenActors = new Set<string>();
  const afterFirstVoteActors = new Set<string>();
  let firstVoteDelaySumMs = 0;
  let firstVoteDelayCount = 0;

  const feedSourceMap = new Map<
    'minat' | 'ramai' | 'eksplorasi' | 'wajib',
    { impressions: number; votes: number }
  >([
    ['minat', { impressions: 0, votes: 0 }],
    ['ramai', { impressions: 0, votes: 0 }],
    ['eksplorasi', { impressions: 0, votes: 0 }],
    ['wajib', { impressions: 0, votes: 0 }],
  ]);
  const searchQueryAgg = new Map<string, { count: number; totalResults: number }>();
  const noResultSearchAgg = new Map<string, number>();
  const hintKindCounts = new Map<string, number>();
  const autoAdvanceCancelReasons = new Map<string, number>();
  const actorTimelineForSessions = new Map<
    string,
    Array<{ tsMs: number; event: DebateAnalyticsEventName }>
  >();
  const autoAdvanceReleaseTs = analyticsDb.autoAdvanceReleaseAt || new Date().toISOString();
  const autoAdvanceReleaseMs = Date.parse(autoAdvanceReleaseTs) || Date.now();
  const autoAdvanceReleaseDateWib = getWibDateKey(autoAdvanceReleaseMs);
  const actorFirstAppOpenMs = new Map<string, number>();
  const appOpenToFirstVoteSamples: number[] = [];
  const countedFirstVoteActors = new Set<string>();
  const splashDurationSamples: number[] = [];
  const introTimeOnScreenSamples: number[] = [];
  const actorMaxVoteN = new Map<string, number>();
  const actorVoteCastCount = new Map<string, number>();
  const actorFirstEntryPath = new Map<string, AnalyticsEntryPath>();
  const pollViewedActorsByPath: Record<AnalyticsEntryPath, Set<string>> = {
    beranda: new Set<string>(),
    share_link: new Set<string>(),
  };
  const voteSavedActorsByPath: Record<AnalyticsEntryPath, Set<string>> = {
    beranda: new Set<string>(),
    share_link: new Set<string>(),
  };
  const voterFirstVoteDateWib = new Map<string, string>();
  const koleksiReleaseTs = analyticsDb.koleksiReleaseAt || new Date().toISOString();
  const koleksiReleaseMs = Date.parse(koleksiReleaseTs) || Date.now();
  const koleksiReleaseDateWib = getWibDateKey(koleksiReleaseMs);
  const stickerTapperActors = new Set<string>();
  const cardOwnerActors = new Set<string>();
  const cardUnlockCounts: Record<string, { regular: number; gold: number }> = {};
  const actorCategoriesBefore = new Map<string, Set<string>>();
  const actorCategoriesAfter = new Map<string, Set<string>>();
  const actorVoteHistoryByDate = new Map<string, Array<{ dateWib: string; cardId: string }>>();
  const seenQualityVoteKey = new Set<string>();
  const timeToVoteBeforeSamples: number[] = [];
  const timeToVoteAfterSamples: number[] = [];
  let twoOptionVotesBefore = 0;
  let twoOptionFirstPickBefore = 0;
  let twoOptionVotesAfter = 0;
  let twoOptionFirstPickAfter = 0;
  const entrySrcSessions: Record<'wa_koleksi' | 'wa_hasil', Set<string>> = {
    wa_koleksi: new Set<string>(),
    wa_hasil: new Set<string>(),
  };
  const sessionVotedCards = new Map<string, Set<string>>();
  const sessionEndDistribution: Record<string, number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5+': 0,
  };

  const normalizeFeedSrc = (
    raw: unknown
  ): 'minat' | 'ramai' | 'eksplorasi' | 'wajib' | null => {
    if (raw === 'minat' || raw === 'ramai' || raw === 'eksplorasi' || raw === 'wajib') {
      return raw;
    }
    return null;
  };

  for (const ev of analyticsDb.events) {
    if (ev.dateKeyWib < cutoffDateWib) continue;
    const actorProfile = analyticsDb.actors[ev.actorKey];
    if (
      excludeAdminOrTest &&
      (ev.isAdminOrTest || actorProfile?.isAdminOrTest || (ev.cardId && excludedCardIds?.has(ev.cardId)))
    ) {
      continue;
    }
    if (excludeRefPoll && ev.fromRefPoll) continue;

    eventCounts[ev.event] = (eventCounts[ev.event] || 0) + 1;
    uniqueActors.add(ev.actorKey);

    const evMs = Date.parse(ev.timestamp) || 0;
    const isBeforeRelease = evMs > 0 && evMs < releaseMs;

    if (evMs > 0) {
      let actorList = actorTimelineForSessions.get(ev.actorKey);
      if (!actorList) {
        actorList = [];
        actorTimelineForSessions.set(ev.actorKey, actorList);
      }
      actorList.push({ tsMs: evMs, event: ev.event });
    }

    if (ev.event === 'auto_advance_cancelled') {
      const reason =
        String(ev.meta?.reason || ev.action || 'other')
          .trim()
          .slice(0, 48) || 'other';
      autoAdvanceCancelReasons.set(reason, (autoAdvanceCancelReasons.get(reason) || 0) + 1);
    }

    const resolvedEntryPath: AnalyticsEntryPath =
      ev.entryPath === 'share_link' || ev.fromRefPoll || ev.event === 'share_visit'
        ? 'share_link'
        : ev.entryPath === 'beranda'
          ? 'beranda'
          : actorFirstEntryPath.get(ev.actorKey) || 'beranda';
    if (!actorFirstEntryPath.has(ev.actorKey)) {
      actorFirstEntryPath.set(ev.actorKey, resolvedEntryPath);
    }

    if (ev.event === 'sticker_tapped') {
      stickerTapperActors.add(ev.actorKey);
    } else if (ev.event === 'entry_src') {
      const srcVal = String(ev.meta?.src || ev.entrySource || '')
        .trim()
        .toLowerCase();
      if (srcVal === 'wa_koleksi' || srcVal === 'wa_hasil') {
        const sessKey = `${ev.actorKey}::${ev.sessionId || ev.dateKeyWib}`;
        entrySrcSessions[srcVal].add(sessKey);
      }
    }

    if (ev.event === 'poll_viewed' || ev.event === 'first_card_seen') {
      const actorPath = actorFirstEntryPath.get(ev.actorKey) || resolvedEntryPath;
      pollViewedActorsByPath[actorPath].add(ev.actorKey);
    } else if (ev.event === 'vote_saved') {
      const actorPath = actorFirstEntryPath.get(ev.actorKey) || resolvedEntryPath;
      voteSavedActorsByPath[actorPath].add(ev.actorKey);
      const prevVoteDate = voterFirstVoteDateWib.get(ev.actorKey);
      if (!prevVoteDate || ev.dateKeyWib < prevVoteDate) {
        voterFirstVoteDateWib.set(ev.actorKey, ev.dateKeyWib);
      }
      if (ev.cardId) {
        const list = actorVoteHistoryByDate.get(ev.actorKey) || [];
        list.push({ dateWib: ev.dateKeyWib, cardId: ev.cardId });
        actorVoteHistoryByDate.set(ev.actorKey, list);

        const sessKey = `${ev.actorKey}::${ev.sessionId || ev.dateKeyWib}`;
        let set = sessionVotedCards.get(sessKey);
        if (!set) {
          set = new Set<string>();
          sessionVotedCards.set(sessKey, set);
        }
        set.add(ev.cardId);

        const rawEntrySrc = String(ev.entrySource || '')
          .trim()
          .toLowerCase();
        if (rawEntrySrc === 'wa_koleksi' || rawEntrySrc === 'wa_hasil') {
          entrySrcSessions[rawEntrySrc].add(sessKey);
        }
      }
    }

      if (ev.event === 'vote_cast' || ev.event === 'vote_saved') {
      const rawCat = typeof ev.meta?.category === 'string' ? ev.meta.category.trim() : '';
      if (rawCat) {
        const isBeforeKoleksiCat = evMs > 0 && evMs < koleksiReleaseMs;
        const targetMap = isBeforeKoleksiCat ? actorCategoriesBefore : actorCategoriesAfter;
        let catSet = targetMap.get(ev.actorKey);
        if (!catSet) {
          catSet = new Set<string>();
          targetMap.set(ev.actorKey, catSet);
        }
        catSet.add(rawCat);
      }
      const qKey = ev.cardId ? `${ev.actorKey}::${ev.cardId}` : '';
      if (qKey && !seenQualityVoteKey.has(qKey)) {
        const rawTtv = ev.meta?.time_to_vote_ms;
        const rawOptCount = ev.meta?.option_count;
        const rawPickedFirst = ev.meta?.picked_first_option;
        const hasQualityFields =
          typeof rawTtv === 'number' || typeof rawPickedFirst === 'boolean';
        if (hasQualityFields) {
          seenQualityVoteKey.add(qKey);
          const isBeforeKoleksi = evMs > 0 && evMs < koleksiReleaseMs;
          if (
            typeof rawTtv === 'number' &&
            Number.isFinite(rawTtv) &&
            rawTtv >= 0 &&
            rawTtv <= 600_000
          ) {
            if (isBeforeKoleksi) timeToVoteBeforeSamples.push(Math.round(rawTtv));
            else timeToVoteAfterSamples.push(Math.round(rawTtv));
          }
          if (rawOptCount === 2 && typeof rawPickedFirst === 'boolean') {
            if (isBeforeKoleksi) {
              twoOptionVotesBefore += 1;
              if (rawPickedFirst) twoOptionFirstPickBefore += 1;
            } else {
              twoOptionVotesAfter += 1;
              if (rawPickedFirst) twoOptionFirstPickAfter += 1;
            }
          }
        }
      }
    }

    if (ev.event === 'card_unlocked') {
      cardOwnerActors.add(ev.actorKey);
      const cid = typeof ev.meta?.cardId === 'string' ? ev.meta.cardId.trim() : '';
      const tier = ev.meta?.tier === 'gold' ? 'gold' : 'regular';
      if (cid) {
        if (!cardUnlockCounts[cid]) cardUnlockCounts[cid] = { regular: 0, gold: 0 };
        cardUnlockCounts[cid][tier] += 1;
      }
    } else if (ev.event === 'card_sheet_opened') {
      stickerTapperActors.add(ev.actorKey);
    }

    if (ev.event === 'vote_cast') {
      voterActorsFromEvents.add(ev.actorKey);
      actorVoteCastCount.set(ev.actorKey, (actorVoteCastCount.get(ev.actorKey) || 0) + 1);
      const prevVoteDate = voterFirstVoteDateWib.get(ev.actorKey);
      if (!prevVoteDate || ev.dateKeyWib < prevVoteDate) {
        voterFirstVoteDateWib.set(ev.actorKey, ev.dateKeyWib);
      }
      if (ev.cardId) {
        const list = actorVoteHistoryByDate.get(ev.actorKey) || [];
        if (!list.some((x) => x.dateWib === ev.dateKeyWib && x.cardId === ev.cardId)) {
          list.push({ dateWib: ev.dateKeyWib, cardId: ev.cardId });
          actorVoteHistoryByDate.set(ev.actorKey, list);
        }
        const sessKey = `${ev.actorKey}::${ev.sessionId || ev.dateKeyWib}`;
        let set = sessionVotedCards.get(sessKey);
        if (!set) {
          set = new Set<string>();
          sessionVotedCards.set(sessKey, set);
        }
        set.add(ev.cardId);
      }
      if (isBeforeRelease) beforeVotes += 1;
      const method = ev.meta?.vote_method;
      if (method === 'swipe') swipeCount += 1;
      else if (method === 'tap') tapCount += 1;
      const src = normalizeFeedSrc(ev.meta?.feedSource);
      if (src) {
        feedSourceMap.get(src)!.votes += 1;
      }
    } else if (ev.event === 'vote_n') {
      const rawN = Number(ev.meta?.n ?? ev.action ?? 0);
      if (Number.isFinite(rawN) && rawN >= 1) {
        const prevMax = actorMaxVoteN.get(ev.actorKey) || 0;
        if (rawN > prevMax) actorMaxVoteN.set(ev.actorKey, Math.round(rawN));
      }
    } else if (ev.event === 'session_end_after_vote_n') {
      const rawN = Number(ev.meta?.n ?? ev.action ?? 0);
      if (Number.isFinite(rawN) && rawN >= 1) {
        const key = rawN >= 5 ? '5+' : String(Math.round(rawN));
        sessionEndDistribution[key] = (sessionEndDistribution[key] || 0) + 1;
      }
    } else if (ev.event === 'splash_duration_ms') {
      const dur = Number(ev.meta?.durationMs ?? ev.action ?? -1);
      if (Number.isFinite(dur) && dur >= 0 && dur <= 30_000) {
        splashDurationSamples.push(Math.round(dur));
      }
    } else if (ev.event === 'intro_time_on_screen_ms') {
      const dur = Number(ev.meta?.durationMs ?? ev.action ?? -1);
      if (Number.isFinite(dur) && dur >= 0 && dur <= 600_000) {
        introTimeOnScreenSamples.push(Math.round(dur));
      }
    } else if (ev.event === 'card_impression') {
      if (isBeforeRelease) beforeImpressions += 1;
      const src = normalizeFeedSrc(ev.meta?.feedSource);
      if (src) {
        feedSourceMap.get(src)!.impressions += 1;
      }
    } else if (ev.event === 'feed_source') {
      const src = normalizeFeedSrc(ev.meta?.source || ev.meta?.feedSource || ev.action);
      if (src) {
        if (ev.action === 'vote' || ev.meta?.stage === 'vote') {
          feedSourceMap.get(src)!.votes += 1;
        } else {
          feedSourceMap.get(src)!.impressions += 1;
        }
      }
    } else if (ev.event === 'search_query') {
      const q = String(ev.meta?.query || ev.action || '').trim().toLowerCase().slice(0, 80);
      if (q) {
        const resCount = typeof ev.meta?.resultCount === 'number' ? ev.meta.resultCount : 0;
        const curr = searchQueryAgg.get(q) || { count: 0, totalResults: 0 };
        curr.count += 1;
        curr.totalResults += resCount;
        searchQueryAgg.set(q, curr);
      }
    } else if (ev.event === 'search_no_result') {
      const q = String(ev.meta?.query || ev.action || '').trim().toLowerCase().slice(0, 80);
      if (q) {
        noResultSearchAgg.set(q, (noResultSearchAgg.get(q) || 0) + 1);
      }
    } else if (ev.event === 'app_open') {
      if (evMs > 0) {
        const prevOpen = actorFirstAppOpenMs.get(ev.actorKey);
        if (!prevOpen || evMs < prevOpen) {
          actorFirstAppOpenMs.set(ev.actorKey, evMs);
        }
      }
    } else if (ev.event === 'hint_shown') {
      const kind = String(ev.meta?.kind || ev.action || 'other').trim().slice(0, 48) || 'other';
      hintKindCounts.set(kind, (hintKindCounts.get(kind) || 0) + 1);
    } else if (ev.event === 'first_card_seen') {
      afterSeenActors.add(ev.actorKey);
    } else if (ev.event === 'first_vote') {
      afterFirstVoteActors.add(ev.actorKey);
      const delayMs = ev.meta?.delayMs;
      if (typeof delayMs === 'number' && Number.isFinite(delayMs) && delayMs >= 0 && delayMs <= 3_600_000) {
        firstVoteDelaySumMs += delayMs;
        firstVoteDelayCount += 1;
      }
      if (!countedFirstVoteActors.has(ev.actorKey)) {
        const explicitFromIntro = ev.meta?.introToFirstVoteMs;
        const explicitFromOpen = ev.meta?.appOpenToFirstVoteMs;
        let measuredMs: number | null = null;
        if (
          typeof explicitFromIntro === 'number' &&
          Number.isFinite(explicitFromIntro) &&
          explicitFromIntro >= 0 &&
          explicitFromIntro <= 3_600_000
        ) {
          measuredMs = explicitFromIntro;
        } else if (
          typeof explicitFromOpen === 'number' &&
          Number.isFinite(explicitFromOpen) &&
          explicitFromOpen >= 0 &&
          explicitFromOpen <= 3_600_000
        ) {
          measuredMs = explicitFromOpen;
        } else if (evMs > 0 && actorFirstAppOpenMs.has(ev.actorKey)) {
          const diff = evMs - (actorFirstAppOpenMs.get(ev.actorKey) || 0);
          if (diff >= 0 && diff <= 3_600_000) {
            measuredMs = diff;
          }
        } else if (
          typeof delayMs === 'number' &&
          Number.isFinite(delayMs) &&
          delayMs >= 0 &&
          delayMs <= 3_600_000
        ) {
          measuredMs = delayMs;
        }
        if (measuredMs !== null) {
          countedFirstVoteActors.add(ev.actorKey);
          appOpenToFirstVoteSamples.push(measuredMs);
        }
      }
    }
    if (ev.event === 'comment_sheet_opened') {
      commentOpenerActors.add(ev.actorKey);
    }

    if (ev.cardId) {
      const b = ensureCardBucket(ev.cardId);
      if (ev.event === 'card_impression') b.impressions += 1;
      else if (ev.event === 'carousel_slide_viewed') b.slideViews += 1;
      else if (ev.event === 'vote_cast') b.votes += 1;
      else if (ev.event === 'result_viewed') b.resultViews += 1;
      else if (ev.event === 'share_opened') b.shareOpened += 1;
      else if (ev.event === 'share_completed') b.shareCompleted += 1;
      else if (ev.event === 'comment_sheet_opened') b.commentSheetOpened += 1;
      else if (ev.event === 'comment_posted') b.commentPosted += 1;
    }
  }

  // Merge card fallback counters (impressions/votes/shares already recorded before P1 analytics)
  const allCardIds = new Set<string>([
    ...perCardRaw.keys(),
    ...Object.keys(params.cardImpressionsFallback || {}),
    ...Object.keys(params.cardVotesFallback || {}),
    ...Object.keys(params.cardSharesFallback || {}),
  ]);

  const perCard: Record<string, PerCardAnalyticsMetrics> = {};
  let totalCardImpressions = 0;
  let totalCardVotes = 0;
  let totalCardShares = 0;

  for (const cardId of allCardIds) {
    const b = perCardRaw.get(cardId);
    const impressions = Math.max(b?.impressions || 0, params.cardImpressionsFallback?.[cardId] || 0);
    const votes = params.cardVotesFallback ? params.cardVotesFallback[cardId] || 0 : b?.votes || 0;
    const shareCompleted = Math.max(
      b?.shareCompleted || 0,
      params.cardSharesFallback?.[cardId] || 0
    );
    const shareOpened = Math.max(b?.shareOpened || 0, shareCompleted);
    const voteRatePct =
      impressions > 0 ? Math.min(100, Math.round((votes / impressions) * 1000) / 10) : 0;
    const shareDenominator = votes > 0 ? votes : impressions;
    const shareRatePct =
      shareDenominator > 0
        ? Math.min(100, Math.round((shareCompleted / shareDenominator) * 1000) / 10)
        : 0;

    totalCardImpressions += impressions;
    totalCardVotes += votes;
    totalCardShares += shareCompleted;

    perCard[cardId] = {
      cardId,
      impressions,
      slideViews: b?.slideViews || 0,
      votes,
      resultViews: b?.resultViews || 0,
      shareOpened,
      shareCompleted,
      commentSheetOpened: b?.commentSheetOpened || 0,
      commentPosted: b?.commentPosted || 0,
      voteRatePct,
      shareRatePct,
    };
  }

  const combinedVoters = new Set<string>([
    ...voterActorsFromEvents,
    ...(params.voterActorKeys ? Array.from(params.voterActorKeys) : []),
  ]);
  let voterOpenedCommentsCount = 0;
  for (const actor of combinedVoters) {
    if (commentOpenerActors.has(actor)) {
      voterOpenedCommentsCount += 1;
    }
  }
  const totalVotersCount = combinedVoters.size;
  const voterCommentOpenRatePct =
    totalVotersCount > 0
      ? Math.round((voterOpenedCommentsCount / totalVotersCount) * 1000) / 10
      : 0;

  const overallVoteRatePct =
    totalCardImpressions > 0
      ? Math.min(100, Math.round((totalCardVotes / totalCardImpressions) * 1000) / 10)
      : 0;
  const overallShareBase = totalCardVotes > 0 ? totalCardVotes : totalCardImpressions;
  const overallShareRatePct =
    overallShareBase > 0
      ? Math.min(100, Math.round((totalCardShares / overallShareBase) * 1000) / 10)
      : 0;

  // Weekly D1 & D7 Retention Cohorts over last 60 days (Monday–Sunday WIB)
  const cohortMap = new Map<
    string,
    {
      cohortSize: number;
      d1Eligible: number;
      d1Retained: number;
      d7Eligible: number;
      d7Retained: number;
    }
  >();

  // Seed last 9 weeks so the table always shows a clean weekly timeline
  const currentMonday = getMondayDateKey(todayWib);
  for (let w = 0; w < 9; w += 1) {
    const wk = addDaysToDateKey(currentMonday, -w * 7);
    if (wk < addDaysToDateKey(cutoffDateWib, -6)) break;
    cohortMap.set(wk, {
      cohortSize: 0,
      d1Eligible: 0,
      d1Retained: 0,
      d7Eligible: 0,
      d7Retained: 0,
    });
  }

  for (const profile of Object.values(analyticsDb.actors)) {
    if (excludeAdminOrTest && profile.isAdminOrTest) continue;
    const firstDate = profile.firstSeenDateWib;
    if (!firstDate || firstDate < cutoffDateWib) continue;

    const weekStart = getMondayDateKey(firstDate);
    let bucket = cohortMap.get(weekStart);
    if (!bucket) {
      bucket = {
        cohortSize: 0,
        d1Eligible: 0,
        d1Retained: 0,
        d7Eligible: 0,
        d7Retained: 0,
      };
      cohortMap.set(weekStart, bucket);
    }

    const activeSet = new Set(profile.activeDatesWib);
    bucket.cohortSize += 1;

    const d1Date = addDaysToDateKey(firstDate, 1);
    if (d1Date <= todayWib) {
      bucket.d1Eligible += 1;
      if (activeSet.has(d1Date)) {
        bucket.d1Retained += 1;
      }
    }

    const d7Date = addDaysToDateKey(firstDate, 7);
    if (d7Date <= todayWib) {
      bucket.d7Eligible += 1;
      if (activeSet.has(d7Date)) {
        bucket.d7Retained += 1;
      }
    }
  }

  const weeklyRetention: WeeklyRetentionCohort[] = Array.from(cohortMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStartWib, stat]) => {
      const weekEndWib = addDaysToDateKey(weekStartWib, 6);
      return {
        weekStartWib,
        weekLabel: `${formatShortDateId(weekStartWib)} – ${formatShortDateId(weekEndWib)}`,
        cohortSize: stat.cohortSize,
        d1Eligible: stat.d1Eligible,
        d1Retained: stat.d1Retained,
        d1RatePct:
          stat.d1Eligible > 0
            ? Math.round((stat.d1Retained / stat.d1Eligible) * 1000) / 10
            : null,
        d7Eligible: stat.d7Eligible,
        d7Retained: stat.d7Retained,
        d7RatePct:
          stat.d7Eligible > 0
            ? Math.round((stat.d7Retained / stat.d7Eligible) * 1000) / 10
            : null,
      };
    });

  const totalTwoOptionVotes = swipeCount + tapCount;
  const swipePct =
    totalTwoOptionVotes > 0 ? Math.round((swipeCount / totalTwoOptionVotes) * 1000) / 10 : 0;
  const tapPct =
    totalTwoOptionVotes > 0 ? Math.round((tapCount / totalTwoOptionVotes) * 1000) / 10 : 0;

  const afterSeenCount = Math.max(afterSeenActors.size, eventCounts.first_card_seen);
  const afterFirstVotesCount = Math.max(afterFirstVoteActors.size, eventCounts.first_vote);

  const FEED_SOURCE_LABELS: Record<'minat' | 'ramai' | 'eksplorasi' | 'wajib', string> = {
    minat: 'Minat (~60%)',
    ramai: 'Ramai 48 jam (~25%)',
    eksplorasi: 'Eksplorasi (~15%)',
    wajib: 'Wajib (Insight / Sponsor)',
  };

  const feedSourcePerformance: FeedSourcePerformanceRow[] = (
    ['minat', 'ramai', 'eksplorasi', 'wajib'] as const
  ).map((source) => {
    const stat = feedSourceMap.get(source) || { impressions: 0, votes: 0 };
    const voteRatePct =
      stat.impressions > 0
        ? Math.min(100, Math.round((stat.votes / stat.impressions) * 1000) / 10)
        : 0;
    return {
      source,
      label: FEED_SOURCE_LABELS[source],
      impressions: stat.impressions,
      votes: stat.votes,
      voteRatePct,
    };
  });

  const topSearchQueries: SearchQueryStatRow[] = Array.from(searchQueryAgg.entries())
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([query, stat]) => ({
      query,
      count: stat.count,
      avgResults: stat.count > 0 ? Math.round((stat.totalResults / stat.count) * 10) / 10 : 0,
    }));

  const topNoResultSearchQueries: SearchQueryStatRow[] = Array.from(noResultSearchAgg.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([query, count]) => ({ query, count }));

  const introShown = eventCounts.intro_shown || 0;
  const introStart = eventCounts.intro_start || 0;
  const introSkip = eventCounts.intro_skip || 0;
  const welcomeShown = (eventCounts.welcome_shown || 0) + introShown;
  const welcomeStart = (eventCounts.welcome_start || 0) + introStart;
  const welcomeSkip = (eventCounts.welcome_skip || 0) + introSkip;
  const welcomeStartRatePct =
    welcomeShown > 0
      ? Math.min(100, Math.round((welcomeStart / welcomeShown) * 1000) / 10)
      : null;
  const introStartRatePct =
    introShown > 0
      ? Math.min(100, Math.round((introStart / introShown) * 1000) / 10)
      : welcomeStartRatePct;

  const sortedSplash = [...splashDurationSamples].sort((a, b) => a - b);
  const medianSplashDurationMs =
    sortedSplash.length > 0 ? sortedSplash[Math.floor(sortedSplash.length / 2)] : null;
  const sortedIntroTime = [...introTimeOnScreenSamples].sort((a, b) => a - b);
  const medianIntroTimeOnScreenMs =
    sortedIntroTime.length > 0 ? sortedIntroTime[Math.floor(sortedIntroTime.length / 2)] : null;

  const sortedSamples = [...appOpenToFirstVoteSamples].sort((a, b) => a - b);
  const firstVoteWithin30sCount = sortedSamples.filter((ms) => ms <= 30_000).length;
  const firstVoteWithin30sRatePct =
    sortedSamples.length > 0
      ? Math.round((firstVoteWithin30sCount / sortedSamples.length) * 1000) / 10
      : null;
  const avgAppOpenToFirstVoteMs =
    sortedSamples.length > 0
      ? Math.round(sortedSamples.reduce((acc, v) => acc + v, 0) / sortedSamples.length)
      : null;
  const medianAppOpenToFirstVoteMs =
    sortedSamples.length > 0
      ? sortedSamples[Math.floor(sortedSamples.length / 2)]
      : null;
  const hintCounts: Record<string, number> = {};
  for (const [k, v] of hintKindCounts.entries()) {
    hintCounts[k] = v;
  }

  // Votes per session before vs after Auto-Advance feature release (30-min session timeout)
  const SESSION_GAP_MS = 30 * 60 * 1000;
  const APP_OPEN_NEW_SESSION_GAP_MS = 5 * 60 * 1000;
  let beforeSessionsCount = 0;
  let beforeTotalVotes = 0;
  let afterSessionsCount = 0;
  let afterTotalVotes = 0;

  for (const events of actorTimelineForSessions.values()) {
    events.sort((a, b) => a.tsMs - b.tsMs);
    let sessionStartMs = 0;
    let lastTsMs = 0;
    let sessionVotes = 0;

    const flushSession = () => {
      if (!sessionStartMs) return;
      if (sessionStartMs < autoAdvanceReleaseMs) {
        beforeSessionsCount += 1;
        beforeTotalVotes += sessionVotes;
      } else {
        afterSessionsCount += 1;
        afterTotalVotes += sessionVotes;
      }
    };

    for (const item of events) {
      const startsNew =
        !sessionStartMs ||
        item.tsMs - lastTsMs > SESSION_GAP_MS ||
        (item.event === 'app_open' && item.tsMs - lastTsMs > APP_OPEN_NEW_SESSION_GAP_MS);
      if (startsNew) {
        flushSession();
        sessionStartMs = item.tsMs;
        sessionVotes = 0;
      }
      if (item.event === 'vote_cast') {
        sessionVotes += 1;
      }
      lastTsMs = item.tsMs;
    }
    flushSession();
  }

  const beforeVotesPerSession =
    beforeSessionsCount > 0
      ? Math.round((beforeTotalVotes / beforeSessionsCount) * 100) / 100
      : null;
  const afterVotesPerSession =
    afterSessionsCount > 0
      ? Math.round((afterTotalVotes / afterSessionsCount) * 100) / 100
      : null;
  const votesPerSessionDeltaPct =
    beforeVotesPerSession !== null && beforeVotesPerSession > 0 && afterVotesPerSession !== null
      ? Math.round(((afterVotesPerSession - beforeVotesPerSession) / beforeVotesPerSession) * 1000) /
        10
      : null;

  const cancelReasons: Record<string, number> = {};
  for (const [reason, count] of autoAdvanceCancelReasons.entries()) {
    cancelReasons[reason] = count;
  }

  // Funnel Vote 1 -> 2 -> 3 -> 5 (combining explicit vote_n milestones and cumulative vote_cast per actor)
  const allFunnelActors = new Set<string>([
    ...actorMaxVoteN.keys(),
    ...actorVoteCastCount.keys(),
  ]);
  let vote1Actors = 0;
  let vote2Actors = 0;
  let vote3Actors = 0;
  let vote5Actors = 0;
  for (const actorKey of allFunnelActors) {
    const reached = Math.max(
      actorMaxVoteN.get(actorKey) || 0,
      actorVoteCastCount.get(actorKey) || 0
    );
    if (reached >= 1) vote1Actors += 1;
    if (reached >= 2) vote2Actors += 1;
    if (reached >= 3) vote3Actors += 1;
    if (reached >= 5) vote5Actors += 1;
  }
  const pct1to2 =
    vote1Actors > 0 ? Math.round((vote2Actors / vote1Actors) * 1000) / 10 : null;
  const pct2to3 =
    vote2Actors > 0 ? Math.round((vote3Actors / vote2Actors) * 1000) / 10 : null;
  const pct3to5 =
    vote3Actors > 0 ? Math.round((vote5Actors / vote3Actors) * 1000) / 10 : null;
  const pct1to5 =
    vote1Actors > 0 ? Math.round((vote5Actors / vote1Actors) * 1000) / 10 : null;

  // Phase 3: Activation by entry path (unique new visitors with vote_saved / poll_viewed)
  const overallViewedSet = new Set<string>([
    ...pollViewedActorsByPath.beranda,
    ...pollViewedActorsByPath.share_link,
  ]);
  const overallVoteSavedSet = new Set<string>([
    ...voteSavedActorsByPath.beranda,
    ...voteSavedActorsByPath.share_link,
  ]);
  const makeActivationRow = (
    entryPath: 'beranda' | 'share_link' | 'overall',
    label: string,
    viewedSet: Set<string>,
    savedSet: Set<string>
  ): EntryPathActivationRow => {
    const viewedCount = viewedSet.size;
    let savedAmongViewed = 0;
    for (const a of savedSet) {
      if (viewedSet.has(a)) savedAmongViewed += 1;
    }
    const numerator = viewedCount > 0 ? Math.min(viewedCount, savedAmongViewed) : savedSet.size;
    return {
      entryPath,
      label,
      pollViewedVisitors: viewedCount,
      voteSavedVisitors: savedSet.size,
      activationRatePct:
        viewedCount > 0 ? Math.round((numerator / viewedCount) * 1000) / 10 : null,
    };
  };
  const activationByEntryPath: EntryPathActivationRow[] = [
    makeActivationRow('overall', 'Semua jalur masuk', overallViewedSet, overallVoteSavedSet),
    makeActivationRow('beranda', 'Beranda langsung', pollViewedActorsByPath.beranda, voteSavedActorsByPath.beranda),
    makeActivationRow('share_link', 'Tautan bagikan (/poll)', pollViewedActorsByPath.share_link, voteSavedActorsByPath.share_link),
  ];

  // Phase 3: Voter D7 retention (only count voters whose full 7-day window has elapsed!)
  let d7EligibleVoters = 0;
  let d7RetainedVoters = 0;
  let d7PendingWindowVoters = 0;
  for (const [actorKey, firstVoteDate] of voterFirstVoteDateWib.entries()) {
    const profile = analyticsDb.actors[actorKey];
    if (excludeAdminOrTest && profile?.isAdminOrTest) continue;
    const d7Cutoff = addDaysToDateKey(firstVoteDate, 7);
    if (d7Cutoff > todayWib) {
      d7PendingWindowVoters += 1;
      continue;
    }
    d7EligibleVoters += 1;
    const activeDates = profile?.activeDatesWib || [];
    if (activeDates.some((d) => d >= d7Cutoff)) {
      d7RetainedVoters += 1;
    }
  }
  const voterD7Retention: VoterD7RetentionSummary = {
    eligibleVoters: d7EligibleVoters,
    retainedVoters: d7RetainedVoters,
    ratePct:
      d7EligibleVoters > 0
        ? Math.round((d7RetainedVoters / d7EligibleVoters) * 1000) / 10
        : null,
    pendingWindowVoters: d7PendingWindowVoters,
  };

  // Phase 3: Share loop (share_tap vs share_visit)
  const shareTapCount = eventCounts.share_tap || eventCounts.share_opened || 0;
  const shareVisitCount = eventCounts.share_visit || 0;
  const shareMetrics: ShareMetricsSummary = {
    shareTap: shareTapCount,
    shareVisit: shareVisitCount,
    shareCompleted: eventCounts.share_completed || 0,
    visitPerTapPct:
      shareTapCount > 0 ? Math.round((shareVisitCount / shareTapCount) * 1000) / 10 : null,
  };

  // Koleksi V2 cohort metrics
  let returningFirstTimeVotersCount = 0;
  let returningFirstTimeVotersTappedStickerCount = 0;
  let stickerTappersD7Eligible = 0;
  let stickerTappersD7Retained = 0;
  let stickerTappersD7NewPollCount = 0;
  let nonTappersD7Eligible = 0;
  let nonTappersD7Retained = 0;
  let nonTappersD7NewPollCount = 0;
  let cardOwnersD7Eligible = 0;
  let cardOwnersD7Retained = 0;
  let cardOwnersD7NewPollCount = 0;
  let nonCardOwnersD7Eligible = 0;
  let nonCardOwnersD7Retained = 0;
  let nonCardOwnersD7NewPollCount = 0;

  for (const [actorKey, firstVoteDate] of voterFirstVoteDateWib.entries()) {
    const profile = analyticsDb.actors[actorKey];
    if (excludeAdminOrTest && profile?.isAdminOrTest) continue;
    const activeDates = profile?.activeDatesWib || [];
    const tappedSticker = stickerTapperActors.has(actorKey);
    const ownsCard = cardOwnerActors.has(actorKey);

    const d2 = addDaysToDateKey(firstVoteDate, 2);
    const d14 = addDaysToDateKey(firstVoteDate, 14);
    const returnedD2toD14 = activeDates.some((d) => d >= d2 && d <= d14);
    if (returnedD2toD14) {
      returningFirstTimeVotersCount += 1;
      if (tappedSticker) {
        returningFirstTimeVotersTappedStickerCount += 1;
      }
    }

    const d7Cutoff = addDaysToDateKey(firstVoteDate, 7);
    if (d7Cutoff <= todayWib) {
      const retainedD7 = activeDates.some((d) => d >= d7Cutoff);
      const history = actorVoteHistoryByDate.get(actorKey) || [];
      const day0Cards = new Set<string>(
        history.filter((h) => h.dateWib === firstVoteDate).map((h) => h.cardId)
      );
      const answeredNewOnD7 = history.some(
        (h) => h.dateWib >= d7Cutoff && !day0Cards.has(h.cardId)
      );

      if (tappedSticker) {
        stickerTappersD7Eligible += 1;
        if (retainedD7) stickerTappersD7Retained += 1;
        if (answeredNewOnD7) stickerTappersD7NewPollCount += 1;
      } else {
        nonTappersD7Eligible += 1;
        if (retainedD7) nonTappersD7Retained += 1;
        if (answeredNewOnD7) nonTappersD7NewPollCount += 1;
      }

      if (ownsCard) {
        cardOwnersD7Eligible += 1;
        if (retainedD7) cardOwnersD7Retained += 1;
        if (answeredNewOnD7) cardOwnersD7NewPollCount += 1;
      } else {
        nonCardOwnersD7Eligible += 1;
        if (retainedD7) nonCardOwnersD7Retained += 1;
        if (answeredNewOnD7) nonCardOwnersD7NewPollCount += 1;
      }
    }
  }

  const calcMedian = (arr: number[]): number | null => {
    if (arr.length === 0) return null;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const medianTimeToVoteMsBefore = calcMedian(timeToVoteBeforeSamples);
  const medianTimeToVoteMsAfter = calcMedian(timeToVoteAfterSamples);
  const timeToVoteDropPct =
    medianTimeToVoteMsBefore !== null &&
    medianTimeToVoteMsBefore > 0 &&
    medianTimeToVoteMsAfter !== null
      ? Math.round(
          ((medianTimeToVoteMsBefore - medianTimeToVoteMsAfter) / medianTimeToVoteMsBefore) * 1000
        ) / 10
      : null;
  const timeToVoteDropAlert = timeToVoteDropPct !== null && timeToVoteDropPct > 30;

  const avgSetSize = (m: Map<string, Set<string>>): number | null => {
    if (m.size === 0) return null;
    let total = 0;
    for (const s of m.values()) total += s.size;
    return Math.round((total / m.size) * 100) / 100;
  };

  const entrySrcComparison: EntrySrcExperimentRow[] = (
    [
      { src: 'wa_koleksi' as const, label: 'WhatsApp: Koleksi (wa_koleksi)' },
      { src: 'wa_hasil' as const, label: 'WhatsApp: Hasil polling (wa_hasil)' },
    ]
  ).map(({ src, label }) => {
    const sessSet = entrySrcSessions[src];
    const sessionsOpened = sessSet.size;
    let answeredNewPollCount = 0;
    for (const sk of sessSet) {
      const voted = sessionVotedCards.get(sk);
      if (voted && voted.size > 0) answeredNewPollCount += 1;
    }
    return {
      src,
      label,
      sessionsOpened,
      answeredNewPollCount,
      answeredNewPollRatePct:
        sessionsOpened > 0
          ? Math.round((answeredNewPollCount / sessionsOpened) * 1000) / 10
          : null,
    };
  });

  const koleksiMetrics: KoleksiExperimentMetrics = {
    releaseDateWib: koleksiReleaseDateWib,
    returningFirstTimeVotersCount,
    returningFirstTimeVotersTappedStickerCount,
    returningVoterStickerTapRatePct:
      returningFirstTimeVotersCount > 0
        ? Math.round(
            (returningFirstTimeVotersTappedStickerCount / returningFirstTimeVotersCount) * 1000
          ) / 10
        : null,
    stickerTappersD7Eligible,
    stickerTappersD7Retained,
    stickerTappersD7RatePct:
      stickerTappersD7Eligible > 0
        ? Math.round((stickerTappersD7Retained / stickerTappersD7Eligible) * 1000) / 10
        : null,
    stickerTappersD7NewPollCount,
    stickerTappersD7NewPollRatePct:
      stickerTappersD7Eligible > 0
        ? Math.round((stickerTappersD7NewPollCount / stickerTappersD7Eligible) * 1000) / 10
        : null,
    nonTappersD7Eligible,
    nonTappersD7Retained,
    nonTappersD7RatePct:
      nonTappersD7Eligible > 0
        ? Math.round((nonTappersD7Retained / nonTappersD7Eligible) * 1000) / 10
        : null,
    nonTappersD7NewPollCount,
    nonTappersD7NewPollRatePct:
      nonTappersD7Eligible > 0
        ? Math.round((nonTappersD7NewPollCount / nonTappersD7Eligible) * 1000) / 10
        : null,
    medianTimeToVoteMsBefore,
    medianTimeToVoteMsAfter,
    timeToVoteSamplesBefore: timeToVoteBeforeSamples.length,
    timeToVoteSamplesAfter: timeToVoteAfterSamples.length,
    twoOptionFirstPickRateBeforePct:
      twoOptionVotesBefore > 0
        ? Math.round((twoOptionFirstPickBefore / twoOptionVotesBefore) * 1000) / 10
        : null,
    twoOptionFirstPickRateAfterPct:
      twoOptionVotesAfter > 0
        ? Math.round((twoOptionFirstPickAfter / twoOptionVotesAfter) * 1000) / 10
        : null,
    twoOptionVotesBefore,
    twoOptionVotesAfter,
    entrySrcComparison,
    timeToVoteDropPct,
    timeToVoteDropAlert,
    avgCategoriesPerVoterBefore: avgSetSize(actorCategoriesBefore),
    avgCategoriesPerVoterAfter: avgSetSize(actorCategoriesAfter),
    categoryBreadthVotersBefore: actorCategoriesBefore.size,
    categoryBreadthVotersAfter: actorCategoriesAfter.size,
    cardOwnersD7Eligible,
    cardOwnersD7Retained,
    cardOwnersD7NewPollCount,
    cardOwnersD7NewPollRatePct:
      cardOwnersD7Eligible > 0
        ? Math.round((cardOwnersD7NewPollCount / cardOwnersD7Eligible) * 1000) / 10
        : null,
    nonCardOwnersD7Eligible,
    nonCardOwnersD7Retained,
    nonCardOwnersD7NewPollCount,
    nonCardOwnersD7NewPollRatePct:
      nonCardOwnersD7Eligible > 0
        ? Math.round((nonCardOwnersD7NewPollCount / nonCardOwnersD7Eligible) * 1000) / 10
        : null,
    cardUnlockCounts,
    eventTotals: {
      stickerEarned: eventCounts.sticker_earned || 0,
      claimToastShown: eventCounts.claim_toast_shown || 0,
      koleksiOpened: eventCounts.koleksi_opened || 0,
      stickerTapped: eventCounts.sticker_tapped || 0,
      koleksiNextPollTap: eventCounts.koleksi_next_poll_tap || 0,
      koleksiShared: eventCounts.koleksi_shared || 0,
      entrySrc: eventCounts.entry_src || 0,
      cardProgress: eventCounts.card_progress || 0,
      cardUnlocked: eventCounts.card_unlocked || 0,
      cardSheetOpened: eventCounts.card_sheet_opened || 0,
      cardPollResultOpened: eventCounts.card_poll_result_opened || 0,
      cardNextPollTap: eventCounts.card_next_poll_tap || 0,
    },
  };

  return {
    windowDays: RETENTION_WINDOW_DAYS,
    eventCounts,
    uniqueActors60d: uniqueActors.size,
    overallVoteRatePct,
    overallShareRatePct,
    voterOpenedCommentsCount,
    totalVotersCount,
    voterCommentOpenRatePct,
    weeklyRetention,
    perCard,
    onboardingMetrics: {
      welcomeShown,
      welcomeStart,
      welcomeSkip,
      welcomeStartRatePct,
      introShown,
      introStart,
      introSkip,
      introStartRatePct,
      medianIntroTimeOnScreenMs,
      medianSplashDurationMs,
      splashSamples: sortedSplash.length,
      hintCounts,
      firstVoteSamples: sortedSamples.length,
      firstVoteWithin30sCount,
      firstVoteWithin30sRatePct,
      avgAppOpenToFirstVoteMs,
      medianAppOpenToFirstVoteMs,
    },
    autoAdvanceMetrics: {
      releaseDateWib: autoAdvanceReleaseDateWib,
      autoAdvanceDone: eventCounts.auto_advance_done || 0,
      autoAdvanceCancelled: eventCounts.auto_advance_cancelled || 0,
      nextButtonTap: eventCounts.next_button_tap || 0,
      cancelReasons,
      beforeSessionsCount,
      beforeTotalVotes,
      beforeVotesPerSession,
      afterSessionsCount,
      afterTotalVotes,
      afterVotesPerSession,
      votesPerSessionDeltaPct,
    },
    voteFunnelMetrics: {
      vote1Actors,
      vote2Actors,
      vote3Actors,
      vote5Actors,
      pct1to2,
      pct2to3,
      pct3to5,
      pct1to5,
      resultsSeen: eventCounts.results_seen || 0,
      kenalanShown: eventCounts.kenalan_shown || 0,
      kenalanDismissed: eventCounts.kenalan_dismissed || 0,
      followupShown: eventCounts.followup_shown || 0,
      sessionEndCount: eventCounts.session_end_after_vote_n || 0,
      sessionEndDistribution,
    },
    activationByEntryPath,
    voterD7Retention,
    shareMetrics,
    koleksiMetrics,
    swipeVsTap: {
      swipeCount,
      tapCount,
      totalTwoOptionVotes,
      swipePct,
      tapPct,
    },
    firstCardReleaseComparison: {
      releaseDateWib,
      beforeImpressions,
      beforeVotes,
      beforeVoteRatePct:
        beforeImpressions > 0
          ? Math.min(100, Math.round((beforeVotes / beforeImpressions) * 1000) / 10)
          : null,
      afterFirstCardSeen: afterSeenCount,
      afterFirstVotes: afterFirstVotesCount,
      afterVoteRatePct:
        afterSeenCount > 0
          ? Math.min(100, Math.round((afterFirstVotesCount / afterSeenCount) * 1000) / 10)
          : null,
      avgFirstVoteDelayMs:
        firstVoteDelayCount > 0 ? Math.round(firstVoteDelaySumMs / firstVoteDelayCount) : null,
    },
    feedSourcePerformance,
    topSearchQueries,
    topNoResultSearchQueries,
  };
}

/**
 * Bagian A3: Compute 7-day per-card vote rate (votes / impressions) to rank the best
 * lightweight (RINGAN) card for the very first slot on Home feed.
 */
export async function get7DayCardVoteRates(): Promise<
  Map<string, { impressions: number; votes: number; rate: number }>
> {
  await ensureAnalyticsDbLoaded();
  const todayWib = getWibDateKey(Date.now());
  const cutoff7d = addDaysToDateKey(todayWib, -6);

  const raw = new Map<string, { impressions: number; votes: number }>();
  for (const ev of analyticsDb.events) {
    if (ev.dateKeyWib < cutoff7d || !ev.cardId) continue;
    if (ev.isAdminOrTest) continue;
    if (ev.event !== 'card_impression' && ev.event !== 'vote_cast') continue;
    let bucket = raw.get(ev.cardId);
    if (!bucket) {
      bucket = { impressions: 0, votes: 0 };
      raw.set(ev.cardId, bucket);
    }
    if (ev.event === 'card_impression') bucket.impressions += 1;
    else if (ev.event === 'vote_cast') bucket.votes += 1;
  }

  const out = new Map<string, { impressions: number; votes: number; rate: number }>();
  for (const [cardId, b] of raw.entries()) {
    const rate = b.impressions > 0 ? Math.min(1, b.votes / b.impressions) : b.votes > 0 ? 1 : 0;
    out.set(cardId, { ...b, rate });
  }
  return out;
}

/**
 * 48-hour per-card vote rates for the ~25% hot ("ramai") bucket in personalized "Untukmu" feed.
 */
export async function get48HourCardVoteRates(): Promise<
  Map<string, { impressions: number; votes: number; rate: number }>
> {
  await ensureAnalyticsDbLoaded();
  const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;

  const raw = new Map<string, { impressions: number; votes: number }>();
  for (const ev of analyticsDb.events) {
    if (!ev.cardId || ev.isAdminOrTest) continue;
    if (ev.event !== 'card_impression' && ev.event !== 'vote_cast') continue;
    const evMs = Date.parse(ev.timestamp) || 0;
    if (evMs < cutoffMs) continue;
    let bucket = raw.get(ev.cardId);
    if (!bucket) {
      bucket = { impressions: 0, votes: 0 };
      raw.set(ev.cardId, bucket);
    }
    if (ev.event === 'card_impression') bucket.impressions += 1;
    else if (ev.event === 'vote_cast') bucket.votes += 1;
  }

  const out = new Map<string, { impressions: number; votes: number; rate: number }>();
  for (const [cardId, b] of raw.entries()) {
    const rate = b.impressions > 0 ? Math.min(1, b.votes / b.impressions) : b.votes > 0 ? 1 : 0;
    out.set(cardId, { ...b, rate });
  }
  return out;
}

export async function getTrendingSearchKeywordsFromAnalytics(limit = 6): Promise<string[]> {
  await ensureAnalyticsDbLoaded();
  const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const counts = new Map<string, number>();

  for (const ev of analyticsDb.events) {
    if (ev.event !== 'search_query' || ev.isAdminOrTest) continue;
    const evMs = Date.parse(ev.timestamp) || 0;
    if (evMs < cutoffMs) continue;
    const resCount = typeof ev.meta?.resultCount === 'number' ? ev.meta.resultCount : 1;
    if (resCount <= 0) continue;
    const q = String(ev.meta?.query || ev.action || '').trim().toLowerCase().slice(0, 40);
    if (q.length >= 2) {
      counts.set(q, (counts.get(q) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([q]) => q);
}

export interface D7RetentionByLevelRow {
  levelId: MembershipLevelId;
  levelName: string;
  cohortSize: number;
  d7Eligible: number;
  d7Retained: number;
  d7RatePct: number | null;
}

export async function computeD7RetentionByLevel(
  resolveActorLevel: (actorKey: string) => MembershipLevelId,
  excludeAdminOrTest = true
): Promise<D7RetentionByLevelRow[]> {
  await ensureAnalyticsDbLoaded();
  const todayWib = getWibDateKey(Date.now());
  const cutoffDateWib = addDaysToDateKey(todayWib, -(RETENTION_WINDOW_DAYS - 1));

  const buckets = new Map<
    MembershipLevelId,
    { cohortSize: number; d7Eligible: number; d7Retained: number }
  >();
  for (const lvl of MEMBERSHIP_LEVELS) {
    buckets.set(lvl.id, { cohortSize: 0, d7Eligible: 0, d7Retained: 0 });
  }

  for (const [actorKey, profile] of Object.entries(analyticsDb.actors)) {
    if (excludeAdminOrTest && profile.isAdminOrTest) continue;
    const firstDate = profile.firstSeenDateWib;
    if (!firstDate || firstDate < cutoffDateWib) continue;

    const levelId = resolveActorLevel(actorKey);
    const bucket = buckets.get(levelId) || buckets.get('penonton')!;
    bucket.cohortSize += 1;

    const d7Date = addDaysToDateKey(firstDate, 7);
    if (d7Date <= todayWib) {
      bucket.d7Eligible += 1;
      if (profile.activeDatesWib.includes(d7Date)) {
        bucket.d7Retained += 1;
      }
    }
  }

  return MEMBERSHIP_LEVELS.map((lvl) => {
    const stat = buckets.get(lvl.id) || { cohortSize: 0, d7Eligible: 0, d7Retained: 0 };
    return {
      levelId: lvl.id,
      levelName: lvl.name,
      cohortSize: stat.cohortSize,
      d7Eligible: stat.d7Eligible,
      d7Retained: stat.d7Retained,
      d7RatePct:
        stat.d7Eligible > 0
          ? Math.round((stat.d7Retained / stat.d7Eligible) * 1000) / 10
          : null,
    };
  });
}
